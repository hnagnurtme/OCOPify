import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  BUYER_CANCEL_REQUEST_PREFIX,
  enqueueOrderCancelledEmail,
} from '@/modules/logistics/index.js';
import { FinancialLedgerService, settleCancelRefund } from '@/modules/payments/index.js';
import {
  deriveOrderCodeFromSubOrderCode,
  insertOrderLifecycleNotification,
} from '@/modules/user-profile/index.js';

import type { ReviewVendorCancelDto } from './dto/vendor-order-action.dto.js';

/**
 * The states in which a cancellation can still be reviewed. An allowlist, so a
 * state that settles its money elsewhere (`DISPUTED`, `RETURNED`) can never
 * reach the refund below and pay the buyer twice.
 */
const REVIEWABLE_CANCEL_STATUSES: readonly schema.SubOrderStatus[] = [
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PACKING',
  'SHIPPING',
];

export interface ReviewCancelResult {
  subOrderId: string;
  status: schema.SubOrderStatus;
  approved: boolean;
  message: string;
}

/**
 * The shop's decisions that write rows its own policy does not open: stock,
 * vouchers, refunds and the master order. Runs as admin, so the caller must
 * settle ownership first (`VendorOrdersService`).
 */
@Injectable()
export class SubOrderLifecycleService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(FinancialLedgerService) private readonly ledgerService: FinancialLedgerService,
  ) {}

  /** `AWAITING_CONFIRMATION → CONFIRMED`. */
  async confirmSubOrder(subOrderId: string): Promise<schema.SubOrder> {
    return this.txManager.runAsAdmin('vendor-confirm-sub-order', async (tx) => {
      const [subOrder] = await tx
        .select()
        .from(schema.subOrders)
        .where(eq(schema.subOrders.id, subOrderId))
        .limit(1)
        .for('update');

      if (!subOrder) {
        throw new NotFoundException(`Không tìm thấy đơn con ${subOrderId}`);
      }

      if (subOrder.status !== 'AWAITING_CONFIRMATION') {
        throw new BadRequestException(
          `Đơn con đang ở trạng thái "${subOrder.status}", không thể xác nhận.`,
        );
      }

      const now = new Date();
      const [updated] = await tx
        .update(schema.subOrders)
        .set({
          status: 'CONFIRMED',
          confirmedAt: now,
          updatedAt: now,
        })
        .where(eq(schema.subOrders.id, subOrderId))
        .returning();

      if (!updated) {
        throw new Error('Không thể cập nhật đơn hàng con.');
      }

      await tx.insert(schema.orderStateHistory).values({
        orderId: subOrder.orderId,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        buyerId: subOrder.buyerId,
        entityType: 'SUB_ORDER',
        fromStatus: 'AWAITING_CONFIRMATION',
        toStatus: 'CONFIRMED',
        actorType: 'VENDOR',
        actorId: subOrder.vendorId,
        reason: 'Hợp tác xã xác nhận đơn hàng',
      });

      await insertOrderLifecycleNotification(tx, {
        userId: subOrder.buyerId,
        orderCode: deriveOrderCodeFromSubOrderCode(subOrder.subOrderCode),
        subOrderCode: subOrder.subOrderCode,
        event: 'ORDER_CONFIRMED',
      });

      return updated;
    });
  }

  /**
   * HTX / Người bán xét duyệt yêu cầu hủy đơn hàng từ người mua:
   * - Nếu approved = true: Hủy kiện hàng, trả lại tồn kho vật lý, cập nhật trạng thái đơn
   * - Nếu approved = false: Từ chối hủy, cập nhật lý do từ chối và tiếp tục giao
   */
  async reviewCancelRequest(
    subOrderId: string,
    dto: ReviewVendorCancelDto,
  ): Promise<ReviewCancelResult> {
    return this.txManager.runAsAdmin('vendor-review-cancel-request', async (tx) => {
      const [subOrder] = await tx
        .select()
        .from(schema.subOrders)
        .where(eq(schema.subOrders.id, subOrderId))
        .limit(1)
        .for('update');

      if (!subOrder) {
        throw new NotFoundException(`Không tìm thấy đơn con ${subOrderId}`);
      }

      if (!REVIEWABLE_CANCEL_STATUSES.includes(subOrder.status)) {
        throw new BadRequestException(
          `Đơn con đang ở trạng thái "${subOrder.status}", không thể xử lý yêu cầu hủy.`,
        );
      }

      const [order] = await tx
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, subOrder.orderId))
        .limit(1)
        .for('update');

      if (!order) {
        throw new NotFoundException(`Không tìm thấy đơn hàng tổng ${subOrder.orderId}`);
      }

      const now = new Date();

      // A buyer's request is pending only while the prefix is on the row. With
      // none, an approval is the shop cancelling the order on its own: it is
      // the shop's cancellation (Q33), not the buyer's, and a rejection has
      // nothing to answer.
      const hasBuyerRequest = (subOrder.cancelReason ?? '').startsWith(BUYER_CANCEL_REQUEST_PREFIX);

      if (!hasBuyerRequest) {
        if (!dto.approved) {
          throw new BadRequestException(
            'Đơn hàng này chưa có yêu cầu hủy nào từ khách để từ chối.',
          );
        }
        if (subOrder.status === 'SHIPPING') {
          throw new BadRequestException(
            'Đơn hàng đã bàn giao cho đơn vị vận chuyển, người bán không thể tự hủy.',
          );
        }
      }

      // An undelivered parcel stays `SHIPPING` after it comes back, but its RTO
      // refund already froze the escrow. Cancelling here would refund it again.
      if (dto.approved && subOrder.escrowStatus !== 'HOLDING') {
        throw new BadRequestException(
          'Tiền ký quỹ của đơn này đang bị đóng băng hoặc đã được xử lý, không thể hủy đơn.',
        );
      }

      // Once the courier is bringing the parcel back, the return flow owns it:
      // the shop inspects the goods before any stock goes back. COD has no
      // frozen escrow to tell, so the waybill itself is checked.
      if (dto.approved && subOrder.status === 'SHIPPING') {
        const [parcel] = await tx
          .select({ shippingStatus: schema.shipments.shippingStatus })
          .from(schema.shipments)
          .where(
            and(
              eq(schema.shipments.subOrderId, subOrder.id),
              eq(schema.shipments.direction, 'FORWARD'),
            ),
          )
          .limit(1)
          .for('update');

        if (parcel?.shippingStatus === 'RETURNING' || parcel?.shippingStatus === 'RETURNED') {
          throw new BadRequestException(
            'Kiện hàng đang chuyển hoàn về gian hàng. Hãy xác nhận nhận lại hàng thay vì hủy đơn.',
          );
        }
      }

      if (!dto.approved) {
        const rejectionNote = `[TỪ CHỐI HỦY] ${dto.rejectionReason ?? 'Người bán từ chối yêu cầu hủy đơn'}`;
        await tx
          .update(schema.subOrders)
          .set({
            cancelReason: rejectionNote,
            updatedAt: now,
          })
          .where(eq(schema.subOrders.id, subOrder.id));

        await tx.insert(schema.orderStateHistory).values({
          orderId: order.id,
          subOrderId: subOrder.id,
          vendorId: subOrder.vendorId,
          buyerId: subOrder.buyerId,
          entityType: 'SUB_ORDER',
          fromStatus: subOrder.status,
          toStatus: subOrder.status,
          actorType: 'VENDOR',
          actorId: subOrder.vendorId,
          reason: rejectionNote,
        });

        return {
          subOrderId: subOrder.id,
          status: subOrder.status,
          approved: false,
          message: 'Đã từ chối yêu cầu hủy đơn hàng.',
        };
      }

      const reservations = await tx
        .select()
        .from(schema.stockReservations)
        .where(
          and(
            eq(schema.stockReservations.subOrderId, subOrder.id),
            inArray(schema.stockReservations.status, ['ACTIVE', 'CONSUMED']),
          ),
        )
        .for('update');

      for (const res of reservations) {
        await tx
          .update(schema.productVariants)
          .set({
            stockQuantity: sql`${schema.productVariants.stockQuantity} + ${res.quantity}`,
            updatedAt: now,
          })
          .where(eq(schema.productVariants.id, res.variantId));
      }

      await tx
        .update(schema.stockReservations)
        .set({
          status: 'RELEASED',
          releasedAt: now,
          releaseReason: 'VENDOR_CANCEL_APPROVED',
          updatedAt: now,
        })
        .where(
          and(
            eq(schema.stockReservations.subOrderId, subOrder.id),
            inArray(schema.stockReservations.status, ['ACTIVE', 'CONSUMED']),
          ),
        );

      if (subOrder.vendorVoucherId) {
        await tx
          .update(schema.vendorVouchers)
          .set({
            usedCount: sql`GREATEST(0, ${schema.vendorVouchers.usedCount} - 1)`,
            updatedAt: now,
          })
          .where(eq(schema.vendorVouchers.id, subOrder.vendorVoucherId));
      }

      await tx
        .update(schema.shipments)
        .set({
          shippingStatus: 'CANCELLED',
          updatedAt: now,
        })
        .where(
          and(
            eq(schema.shipments.subOrderId, subOrder.id),
            eq(schema.shipments.direction, 'FORWARD'),
          ),
        );

      const cancelReason = hasBuyerRequest
        ? 'Người bán đã đồng ý yêu cầu hủy đơn hàng'
        : `Người bán chủ động hủy đơn hàng${dto.cancelReason ? `: ${dto.cancelReason}` : ''}`;
      await tx
        .update(schema.subOrders)
        .set({
          status: 'CANCELLED',
          cancelledAt: now,
          cancelReason,
          // The buyer asked and the vendor agreed: the vendor did not cause this
          // cancellation, so it must not count against the shop's rate (Q33).
          // A cancellation the shop starts itself does count.
          cancelInitiator: hasBuyerRequest ? 'BUYER' : 'VENDOR',
          updatedAt: now,
        })
        .where(eq(schema.subOrders.id, subOrder.id));

      const siblingSubOrders = await tx
        .select({ id: schema.subOrders.id, status: schema.subOrders.status })
        .from(schema.subOrders)
        .where(eq(schema.subOrders.orderId, order.id));

      const allCancelled = siblingSubOrders.every(
        (s) => s.id === subOrder.id || s.status === 'CANCELLED',
      );

      if (allCancelled) {
        await tx
          .update(schema.orders)
          .set({
            status: 'CANCELLED',
            cancelledAt: now,
            cancelReason,
            updatedAt: now,
          })
          .where(eq(schema.orders.id, order.id));

        if (order.appliedPlatformVoucherId) {
          await tx
            .update(schema.platformVouchers)
            .set({
              usedCount: sql`GREATEST(0, ${schema.platformVouchers.usedCount} - 1)`,
              updatedAt: now,
            })
            .where(eq(schema.platformVouchers.id, order.appliedPlatformVoucherId));
        }
      }

      const isPaidOnline =
        order.selectedPaymentMethod !== 'COD' &&
        (order.paidAt !== null || order.status === 'PAID' || order.status === 'PROCESSING');

      if (isPaidOnline) {
        const randSuffix = Math.floor(1000 + Math.random() * 9000);
        const refundCode = `RFD-${subOrder.subOrderCode}-${String(randSuffix)}`;
        await settleCancelRefund(tx, this.ledgerService, {
          order,
          subOrder,
          refundCode,
          amountMinor: subOrder.payableMinor,
          reason: hasBuyerRequest ? 'USER_CANCEL' : 'VENDOR_REJECT',
          notes: hasBuyerRequest
            ? 'Hoàn tiền cho kiện hàng được Người bán đồng ý hủy'
            : 'Hoàn tiền cho kiện hàng do Người bán chủ động hủy',
          now,
        });

        await insertOrderLifecycleNotification(tx, {
          userId: subOrder.buyerId,
          orderCode: order.orderCode,
          subOrderCode: subOrder.subOrderCode,
          event: 'ORDER_REFUNDED',
          refundAmountMinor: subOrder.payableMinor,
        });
      }

      await tx.insert(schema.orderStateHistory).values({
        orderId: order.id,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        buyerId: subOrder.buyerId,
        entityType: 'SUB_ORDER',
        fromStatus: subOrder.status,
        toStatus: 'CANCELLED',
        actorType: 'VENDOR',
        actorId: subOrder.vendorId,
        reason: cancelReason,
      });

      await enqueueOrderCancelledEmail(tx, {
        buyerId: subOrder.buyerId,
        aggregateType: 'SUB_ORDER',
        aggregateId: subOrder.id,
        code: subOrder.subOrderCode,
        cancelReason,
        refundAmountMinor: isPaidOnline ? subOrder.payableMinor : 0,
        now,
      });

      return {
        subOrderId: subOrder.id,
        status: 'CANCELLED',
        approved: true,
        message: 'Đã chấp thuận yêu cầu hủy đơn hàng thành công.',
      };
    });
  }
}
