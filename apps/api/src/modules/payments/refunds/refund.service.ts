import { randomInt } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';

import { AppConfig } from '@/config/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';
import {
  insertOrderLifecycleNotification,
  insertVendorNotification,
} from '@/modules/user-profile/index.js';

import { assertRefundFunded } from './cod-settlement.js';
import {
  defaultDisputeReasonCode,
  isDisputeIntakeReason,
  openDisputeForRefund,
} from './dispute-intake.js';
import type { RequestRefundDto, ResolveDisputeDto } from './dto/refund.dto.js';
import { REFUND_INELIGIBILITY_MESSAGES, checkRefundRequestable } from './refund-eligibility.js';
import { refundShare } from './refund-share.js';

/**
 * A decision applied inside the caller's transaction (the dispute desk,
 * DR-0046 §6). `returnGoods` is the officer's call on whether the goods come
 * back; omitted, the customer's choice stored on the refund stands.
 */
export interface ResolveDisputeInTxInput extends ResolveDisputeDto {
  returnGoods?: boolean | undefined;
  /**
   * Spec 7.1 / DR-0057 B8: the officer may approve less than claimed. A
   * smaller amount refunds only that part; the rest of the package's money
   * stays in escrow and is paid to the shop as usual.
   */
  amountMinor?: number | undefined;
}

function maskAccountNumber(acc: string): { masked: string; last4: string } {
  const clean = acc.replace(/\s+/g, '');
  const last4 = clean.slice(-4);
  const masked = `•••• •••• •••• ${last4}`;
  return { masked, last4 };
}

@Injectable()
export class RefundService {
  private readonly logger = new Logger(RefundService.name);

  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(FinancialLedgerService) private readonly ledgerService: FinancialLedgerService,
    @Inject(AppConfig) private readonly config: AppConfig,
  ) {}

  /**
   * Khởi tạo yêu cầu hoàn tiền / trả hàng từ người mua:
   * - Hỗ trợ cả 2 nhánh: Refund Only (hàng tươi sống) hoặc Return & Refund (hàng khô)
   * - Hỗ trợ phương thức nhận hoàn: Chuyển khoản ngân hàng hoặc 100% Voucher sàn OCOPify
   */
  async requestRefund(userId: string, dto: RequestRefundDto): Promise<schema.Refund> {
    return this.txManager.runAsAdmin('refund-request-dispute', async (tx) => {
      const [subOrder] = await tx
        .select()
        .from(schema.subOrders)
        .where(eq(schema.subOrders.id, dto.subOrderId))
        .limit(1);

      if (!subOrder) {
        throw new NotFoundException(`Không tìm thấy đơn hàng con ${dto.subOrderId}`);
      }

      const [order] = await tx
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, subOrder.orderId))
        .limit(1);

      if (order?.buyerId !== userId) {
        throw new ForbiddenException('Bạn không có quyền yêu cầu hoàn tiền cho đơn hàng này.');
      }

      // 1. Kiểm tra đơn đã từng có yêu cầu hoàn tiền đang xử lý hoặc thành công chưa (chỉ cho phép gửi 1 lần)
      const [existingRefund] = await tx
        .select({ id: schema.refunds.id, status: schema.refunds.status })
        .from(schema.refunds)
        .where(
          and(
            eq(schema.refunds.subOrderId, dto.subOrderId),
            inArray(schema.refunds.status, ['PENDING', 'PROCESSING', 'SUCCEEDED']),
          ),
        )
        .limit(1);

      if (existingRefund) {
        throw new BadRequestException(
          'Đơn hàng này đã có yêu cầu trả hàng / hoàn tiền đang được xử lý hoặc đã hoàn tất.',
        );
      }

      const now = new Date();
      const ineligibility = checkRefundRequestable(subOrder, now);
      if (ineligibility !== null) {
        throw new BadRequestException(REFUND_INELIGIBILITY_MESSAGES[ineligibility]);
      }

      const randSuffix = randomInt(1000, 9999);
      const refundCode = `RFD-${subOrder.subOrderCode}-${String(randSuffix)}`;

      let refundBankSnapshot: schema.RefundBankDestinationSnapshot | null = null;
      if (dto.bankAccount) {
        const { masked, last4 } = maskAccountNumber(dto.bankAccount.accountNumber);
        refundBankSnapshot = {
          bankCode: dto.bankAccount.bankCode,
          bankName: dto.bankAccount.bankName,
          accountNumberMasked: masked,
          accountHolderName: dto.bankAccount.accountHolderName.toUpperCase(),
        };

        if (dto.bankAccount.saveForFuture) {
          await tx.insert(schema.userBankAccounts).values({
            userId,
            bankCode: dto.bankAccount.bankCode,
            bankName: dto.bankAccount.bankName,
            accountNumberMasked: masked,
            last4,
            accountHolderName: dto.bankAccount.accountHolderName.toUpperCase(),
            isDefault: false,
          });
        }
      }

      const isVoucher = dto.refundDestinationType === 'PLATFORM_VOUCHER';

      // Mọi yêu cầu hoàn tiền từ khách (kể cả chọn nhận Voucher sàn) đều phải đóng băng ký quỹ
      // và đi qua luồng thẩm định/phân xử trước khi phát hành tiền hoặc voucher (chống trục lợi).
      await tx
        .update(schema.subOrders)
        .set({
          status: 'DISPUTED',
          escrowStatus: 'FROZEN',
          updatedAt: now,
        })
        .where(eq(schema.subOrders.id, subOrder.id));

      const [createdRefund] = await tx
        .insert(schema.refunds)
        .values({
          refundCode,
          orderId: order.id,
          subOrderId: subOrder.id,
          buyerId: userId,
          vendorId: subOrder.vendorId,
          amountMinor: subOrder.payableMinor,
          reason: dto.reason,
          status: 'PROCESSING',
          isReturnRequired: dto.isReturnRequired,
          refundDestinationType: dto.refundDestinationType,
          voucherId: null,
          provider: isVoucher ? 'VOUCHER' : 'COD_BANK_PAYOUT',
          refundBankSnapshot,
          notes: dto.description,
          processedAt: null,
        })
        .returning();

      if (!createdRefund) {
        throw new Error('Không thể tạo bản ghi hoàn tiền.');
      }

      // Mọi lý do khiếu nại từ khách hàng (PERISHABLE_DAMAGED, QUALITY_DISPUTE, GOODS_RETURNED...)
      // đều mở hồ sơ `disputes` để Bàn Phân xử / job duyệt nhanh xử lý thống nhất.
      if (isDisputeIntakeReason(dto.reason)) {
        await openDisputeForRefund(tx, {
          refund: createdRefund,
          subOrder,
          reasonCode: dto.disputeReasonCode ?? defaultDisputeReasonCode(dto.reason),
          evidenceUrls: dto.evidenceImages ?? [],
          publicDomain: this.config.storage.publicDomain,
          now,
        });
      }

      return createdRefund;
    });
  }

  /**
   * Admin / Hệ thống phân xử tranh chấp & Hoàn tất lệnh hoàn tiền
   */
  async resolveDispute(refundId: string, dto: ResolveDisputeDto): Promise<schema.Refund> {
    return this.txManager.runAsAdmin('refund-resolve-dispute', async (tx) => {
      // Ca đã có hồ sơ `disputes` đang chờ thì chỉ bàn Phân xử quyết định, để hồ sơ,
      // sổ cái và nhật ký kiểm toán không lệch nhau (DR-0046 §6).
      const [openDispute] = await tx
        .select({ id: schema.disputes.id })
        .from(schema.disputes)
        .where(
          and(
            eq(schema.disputes.refundId, refundId),
            inArray(schema.disputes.status, ['PENDING', 'RETRIEVING']),
          ),
        )
        .limit(1);
      if (openDispute) {
        throw new BadRequestException(
          'Yêu cầu này đang chờ bàn Phân xử; hãy quyết định tại /disputes/cases.',
        );
      }
      return this.resolveDisputeInTx(tx, refundId, dto);
    });
  }

  /**
   * "Duyệt & Thu hồi hàng" (DR-0057 B2): the refund stays open until the
   * goods reach the vendor; only the return flag is fixed now. A COD order must
   * be settled by the carrier first (DR-0067), so the vendor is never left with
   * returned goods whose refund cannot be paid.
   */
  async markReturnRequiredInTx(tx: Tx, refundId: string, notes?: string): Promise<void> {
    const [target] = await tx
      .select({
        subOrderId: schema.refunds.subOrderId,
        paymentMethod: schema.orders.selectedPaymentMethod,
      })
      .from(schema.refunds)
      .innerJoin(schema.orders, eq(schema.orders.id, schema.refunds.orderId))
      .where(eq(schema.refunds.id, refundId))
      .limit(1);
    if (!target?.subOrderId) {
      throw new NotFoundException(`Không tìm thấy yêu cầu hoàn tiền ${refundId}`);
    }
    await assertRefundFunded(tx, {
      paymentMethod: target.paymentMethod,
      subOrderId: target.subOrderId,
    });

    await tx
      .update(schema.refunds)
      .set({
        isReturnRequired: true,
        ...(notes === undefined ? {} : { notes }),
        updatedAt: new Date(),
      })
      .where(eq(schema.refunds.id, refundId));
  }

  /**
   * The body of `resolveDispute`, in the caller's transaction, so the dispute
   * desk can move the refund, the dispute row and its audit row together.
   */
  async resolveDisputeInTx(
    tx: Tx,
    refundId: string,
    dto: ResolveDisputeInTxInput,
  ): Promise<schema.Refund> {
    const [refund] = await tx
      .select()
      .from(schema.refunds)
      .where(eq(schema.refunds.id, refundId))
      .limit(1);

    if (!refund) {
      throw new NotFoundException(`Không tìm thấy yêu cầu hoàn tiền ${refundId}`);
    }

    if (refund.status === 'SUCCEEDED' || refund.status === 'FAILED') {
      throw new BadRequestException('Yêu cầu khiếu nại này đã được xử lý xong.');
    }

    if (!refund.subOrderId) {
      throw new BadRequestException('Yêu cầu hoàn tiền không liên kết với đơn hàng con.');
    }

    const [subOrder] = await tx
      .select()
      .from(schema.subOrders)
      .where(eq(schema.subOrders.id, refund.subOrderId))
      .limit(1);

    const [order] = await tx
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.id, refund.orderId))
      .limit(1);

    if (!subOrder || !order) {
      throw new NotFoundException('Không tìm thấy thông tin đơn hàng liên quan đến khiếu nại.');
    }

    const now = new Date();
    const returnGoods = dto.returnGoods ?? refund.isReturnRequired;
    const amountMinor = Math.min(dto.amountMinor ?? refund.amountMinor, refund.amountMinor);
    if (amountMinor <= 0) {
      throw new BadRequestException('Số tiền hoàn phải lớn hơn 0.');
    }
    const isPartial = amountMinor < refund.amountMinor;
    if (isPartial && returnGoods) {
      throw new BadRequestException('Chỉ hoàn một phần được khi khách giữ lại hàng.');
    }
    const share = refundShare(amountMinor, subOrder.commissionRateBps);

    if (dto.approved) {
      await assertRefundFunded(tx, {
        paymentMethod: order.selectedPaymentMethod,
        subOrderId: subOrder.id,
      });

      let resolvedVoucherCode: string | null = null;
      let resolvedVoucherId = refund.voucherId;

      if (refund.refundDestinationType === 'PLATFORM_VOUCHER' && !resolvedVoucherId) {
        const voucherSuffix = String(randomInt(1000, 9999));
        resolvedVoucherCode =
          `RFD-${voucherSuffix}-${subOrder.subOrderCode.slice(-6)}`.toUpperCase();

        const [createdVoucher] = await tx
          .insert(schema.platformVouchers)
          .values({
            code: resolvedVoucherCode,
            title: `Voucher hoàn tiền ${new Intl.NumberFormat('vi-VN').format(amountMinor)}₫`,
            description: isPartial
              ? `Voucher bồi hoàn một phần cho đơn hàng #${subOrder.subOrderCode}. Áp dụng cho tài khoản chủ đơn trên OCOPify.`
              : `Voucher bồi hoàn 100% cho đơn hàng #${subOrder.subOrderCode}. Áp dụng cho tài khoản chủ đơn trên OCOPify.`,
            voucherScope: 'ORDER_DISCOUNT',
            discountType: 'FIXED_AMOUNT',
            discountValue: amountMinor,
            minOrderValueMinor: 0n,
            maxDiscountMinor: BigInt(amountMinor),
            usageLimit: 1,
            usedCount: 0,
            startsAt: now,
            expiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000),
            isActive: true,
          })
          .returning();

        resolvedVoucherId = createdVoucher?.id ?? null;
      }

      // Chấp thuận hoàn tiền cho người mua
      const [updatedRefund] = await tx
        .update(schema.refunds)
        .set({
          status: 'SUCCEEDED',
          amountMinor,
          refundScope: isPartial ? 'PARTIAL' : 'FULL',
          prorataBasisMinor: subOrder.payableMinor,
          vendorBorneMinor: share.vendorBorneMinor,
          platformBorneMinor: share.platformBorneMinor,
          isReturnRequired: returnGoods,
          voucherId: resolvedVoucherId,
          notes: dto.notes ?? refund.notes,
          processedAt: now,
          updatedAt: now,
        })
        .where(eq(schema.refunds.id, refundId))
        .returning();

      if (!updatedRefund) {
        throw new Error('Không thể cập nhật trạng thái hoàn tiền.');
      }

      await this.ledgerService.recordCustomerRefundOut(tx, {
        order,
        subOrder,
        refund: updatedRefund,
      });

      // A partial refund leaves the rest of the money in escrow for the shop.
      await tx
        .update(schema.subOrders)
        .set({
          status: returnGoods ? 'RETURNED' : 'COMPLETED',
          escrowStatus: isPartial ? 'HOLDING' : 'REFUNDED',
          updatedAt: now,
        })
        .where(eq(schema.subOrders.id, subOrder.id));

      const siblingSubOrders = await tx
        .select({ id: schema.subOrders.id, status: schema.subOrders.status })
        .from(schema.subOrders)
        .where(eq(schema.subOrders.orderId, order.id));

      const allFinished = siblingSubOrders.every(
        (s) => s.id === subOrder.id || s.status === 'RETURNED' || s.status === 'CANCELLED',
      );

      if (!isPartial && allFinished) {
        await tx
          .update(schema.orders)
          .set({
            status: 'REFUNDED',
            updatedAt: now,
          })
          .where(eq(schema.orders.id, order.id));
      }

      await insertOrderLifecycleNotification(tx, {
        userId: refund.buyerId,
        orderCode: order.orderCode,
        subOrderCode: subOrder.subOrderCode,
        event: 'ORDER_REFUNDED',
        refundAmountMinor: updatedRefund.amountMinor,
        voucherCode: resolvedVoucherCode,
      });
      await insertVendorNotification(tx, subOrder.vendorId, {
        event: 'DISPUTE_REFUNDED',
        subOrderCode: subOrder.subOrderCode,
        refundAmountMinor: updatedRefund.amountMinor,
        vendorBorneMinor: share.vendorBorneMinor,
      });

      return updatedRefund;
    } else {
      // Từ chối khiếu nại -> Mở lại quỹ Escrow cho HTX
      const [updatedRefund] = await tx
        .update(schema.refunds)
        .set({
          status: 'FAILED',
          notes: dto.notes ?? refund.notes,
          updatedAt: now,
        })
        .where(eq(schema.refunds.id, refundId))
        .returning();

      if (!updatedRefund) {
        throw new Error('Không thể cập nhật trạng thái hoàn tiền.');
      }

      await tx
        .update(schema.subOrders)
        .set({
          status: 'DELIVERED',
          escrowStatus: 'HOLDING',
          updatedAt: now,
        })
        .where(eq(schema.subOrders.id, subOrder.id));

      await insertOrderLifecycleNotification(tx, {
        userId: refund.buyerId,
        orderCode: order.orderCode,
        subOrderCode: subOrder.subOrderCode,
        event: 'ORDER_DISPUTE_REJECTED',
        reason: dto.notes ?? null,
      });
      await insertVendorNotification(tx, subOrder.vendorId, {
        event: 'DISPUTE_REJECTED',
        subOrderCode: subOrder.subOrderCode,
      });

      return updatedRefund;
    }
  }

  /**
   * Danh sách các yêu cầu khiếu nại / hoàn tiền
   */
  async listRefunds(userId?: string): Promise<schema.Refund[]> {
    return this.txManager.runAsAdmin('refund-list-refunds', async (tx) => {
      const conditions = [];
      if (userId) {
        conditions.push(eq(schema.refunds.buyerId, userId));
      }

      return tx
        .select()
        .from(schema.refunds)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(schema.refunds.createdAt))
        .limit(50);
    });
  }
}
