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
import { insertOrderLifecycleNotification } from '@/modules/user-profile/index.js';

import { isDisputeIntakeReason, openDisputeForRefund } from './dispute-intake.js';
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
      const initialStatus = isVoucher ? 'SUCCEEDED' : 'PROCESSING';
      const newSubOrderStatus: schema.SubOrderStatus = isVoucher ? 'RETURNED' : 'DISPUTED';
      const newEscrowStatus: schema.EscrowStatus = isVoucher ? 'REFUNDED' : 'FROZEN';

      // Cập nhật trạng thái kiện hàng con: DISPUTED/FROZEN nếu chờ xử lý, RETURNED/REFUNDED nếu hoàn Voucher tức thì
      await tx
        .update(schema.subOrders)
        .set({
          status: newSubOrderStatus,
          escrowStatus: newEscrowStatus,
          updatedAt: now,
        })
        .where(eq(schema.subOrders.id, subOrder.id));

      let voucherId: string | null = null;
      let voucherCode: string | null = null;

      if (isVoucher) {
        const randSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
        voucherCode = `RFD-${randSuffix}-${subOrder.subOrderCode.slice(-6)}`.toUpperCase();

        const [createdVoucher] = await tx
          .insert(schema.platformVouchers)
          .values({
            code: voucherCode,
            title: `Voucher hoàn tiền ${new Intl.NumberFormat('vi-VN').format(subOrder.payableMinor)}₫`,
            description: `Voucher bồi hoàn 100% cho đơn hàng #${subOrder.subOrderCode}. Áp dụng cho mọi đơn hàng trên OCOPify.`,
            voucherScope: 'ORDER_DISCOUNT',
            discountType: 'FIXED_AMOUNT',
            discountValue: subOrder.payableMinor,
            minOrderValueMinor: 0n,
            maxDiscountMinor: BigInt(subOrder.payableMinor),
            usageLimit: 1,
            usedCount: 0,
            startsAt: now,
            expiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000),
            isActive: true,
          })
          .returning();

        voucherId = createdVoucher?.id ?? null;

        await insertOrderLifecycleNotification(tx, {
          userId,
          orderCode: order.orderCode,
          subOrderCode: subOrder.subOrderCode,
          event: 'ORDER_REFUNDED',
          refundAmountMinor: subOrder.payableMinor,
          voucherCode,
        });
      }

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
          status: initialStatus,
          isReturnRequired: dto.isReturnRequired,
          refundDestinationType: dto.refundDestinationType,
          voucherId,
          provider: isVoucher ? 'VOUCHER' : 'COD_BANK_PAYOUT',
          refundBankSnapshot,
          notes: dto.description,
          processedAt: isVoucher ? now : null,
        })
        .returning();

      if (!createdRefund) {
        throw new Error('Không thể tạo bản ghi hoàn tiền.');
      }

      // Một khiếu nại chất lượng chờ phân xử mở luôn hồ sơ `disputes` (plan/10 bước 4f).
      // Hoàn voucher đã xong ngay nên không có gì để phân xử.
      if (!isVoucher && isDisputeIntakeReason(dto.reason)) {
        await openDisputeForRefund(tx, {
          refund: createdRefund,
          subOrder,
          reasonCode: dto.disputeReasonCode ?? 'QUALITY_ISSUE',
          evidenceUrls: dto.evidenceImages ?? [],
          publicDomain: this.config.storage.publicDomain,
          now,
        });
      }

      // Nếu khách chọn hoàn bằng Voucher sàn -> Hoàn tức thì & Ghi nhận sổ cái
      if (isVoucher) {
        await this.ledgerService.recordCustomerRefundOut(tx, {
          order,
          subOrder,
          refund: createdRefund,
        });

        // Kiểm tra xem tất cả các đơn con của đơn tổng này đã kết thúc chưa
        const siblingSubOrders = await tx
          .select({ id: schema.subOrders.id, status: schema.subOrders.status })
          .from(schema.subOrders)
          .where(eq(schema.subOrders.orderId, order.id));

        const allFinished = siblingSubOrders.every(
          (s) => s.id === subOrder.id || s.status === 'RETURNED' || s.status === 'CANCELLED',
        );

        if (allFinished) {
          await tx
            .update(schema.orders)
            .set({
              status: 'REFUNDED',
              updatedAt: now,
            })
            .where(eq(schema.orders.id, order.id));
        }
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
        .where(and(eq(schema.disputes.refundId, refundId), eq(schema.disputes.status, 'PENDING')))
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
   * goods reach the vendor; only the return flag is fixed now.
   */
  async markReturnRequiredInTx(tx: Tx, refundId: string, notes?: string): Promise<void> {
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
      let resolvedVoucherCode: string | null = null;
      let resolvedVoucherId = refund.voucherId;

      if (refund.refundDestinationType === 'PLATFORM_VOUCHER' && !resolvedVoucherId) {
        const randSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
        resolvedVoucherCode = `RFD-${randSuffix}-${subOrder.subOrderCode.slice(-6)}`.toUpperCase();

        const [createdVoucher] = await tx
          .insert(schema.platformVouchers)
          .values({
            code: resolvedVoucherCode,
            title: `Voucher hoàn tiền ${new Intl.NumberFormat('vi-VN').format(amountMinor)}₫`,
            description: `Voucher bồi hoàn cho đơn hàng #${subOrder.subOrderCode}. Áp dụng cho mọi đơn hàng trên OCOPify.`,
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

      if (allFinished) {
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
