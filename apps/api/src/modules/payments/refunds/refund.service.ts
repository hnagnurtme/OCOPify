import { randomInt } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { FinancialLedgerService } from '@/modules/payments/ledger/financial-ledger.service.js';

import type { RequestRefundDto, ResolveDisputeDto } from './dto/refund.dto.js';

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

      const now = new Date();
      const randSuffix = randomInt(1000, 9999);
      const refundCode = `RFD-${subOrder.subOrderCode}-${String(randSuffix)}`;

      // Đóng băng quỹ Escrow ngay lập tức khi phát sinh khiếu nại
      await tx
        .update(schema.subOrders)
        .set({
          status: 'DISPUTED',
          escrowStatus: 'FROZEN',
          updatedAt: now,
        })
        .where(eq(schema.subOrders.id, subOrder.id));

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
          provider: isVoucher ? 'VOUCHER' : 'COD_BANK_PAYOUT',
          refundBankSnapshot,
          notes: dto.description,
          processedAt: isVoucher ? now : null,
        })
        .returning();

      if (!createdRefund) {
        throw new Error('Không thể tạo bản ghi hoàn tiền.');
      }

      // Nếu khách chọn hoàn bằng Voucher sàn -> Hoàn tức thì & Ghi nhận sổ cái
      if (isVoucher) {
        await this.ledgerService.recordCustomerRefundOut(tx, {
          order,
          subOrder,
          refund: createdRefund,
        });

        await tx
          .update(schema.subOrders)
          .set({
            escrowStatus: 'REFUNDED',
            updatedAt: now,
          })
          .where(eq(schema.subOrders.id, subOrder.id));
      }

      return createdRefund;
    });
  }

  /**
   * Admin / Hệ thống phân xử tranh chấp & Hoàn tất lệnh hoàn tiền
   */
  async resolveDispute(refundId: string, dto: ResolveDisputeDto): Promise<schema.Refund> {
    return this.txManager.runAsAdmin('refund-resolve-dispute', async (tx) => {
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

      if (dto.approved) {
        // Chấp thuận hoàn tiền cho người mua
        const [updatedRefund] = await tx
          .update(schema.refunds)
          .set({
            status: 'SUCCEEDED',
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

        await tx
          .update(schema.subOrders)
          .set({
            status: refund.isReturnRequired ? 'RETURNED' : 'COMPLETED',
            escrowStatus: 'REFUNDED',
            updatedAt: now,
          })
          .where(eq(schema.subOrders.id, subOrder.id));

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

        return updatedRefund;
      }
    });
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
