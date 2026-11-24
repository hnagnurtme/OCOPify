import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

/** What the vendor may say about a parcel the carrier brought back undelivered. */
export type RtoReceiptCondition = Extract<
  schema.ShipmentReturnCondition,
  'RESELLABLE' | 'DISCARDED'
>;

/**
 * The vendor's "Đã nhận lại hàng hoàn" (spec 7.2, DR-0057 A2). Until then the
 * parcel is only somewhere on the way back; this closes the sub-order as
 * `RETURNED`, puts the stock back when the goods can still be sold, and
 * releases the shop voucher the order had used.
 *
 * Money is not touched: a prepaid parcel's refund follows the RTO verdict
 * (`settleRtoRefund`), which can happen before or after this receipt.
 */
@Injectable()
export class ShipmentReturnsService {
  constructor(@Inject(TransactionManager) private readonly txManager: TransactionManager) {}

  async receiveRtoParcel(
    subOrderId: string,
    condition: RtoReceiptCondition,
  ): Promise<schema.SubOrder> {
    return this.txManager.runAsAdmin('logistics-receive-rto-parcel', async (tx) => {
      const [subOrder] = await tx
        .select()
        .from(schema.subOrders)
        .where(eq(schema.subOrders.id, subOrderId))
        .limit(1)
        .for('update');
      if (!subOrder) throw new NotFoundException(`Không tìm thấy đơn hàng con ${subOrderId}`);

      const [shipment] = await tx
        .select()
        .from(schema.shipments)
        .where(
          and(
            eq(schema.shipments.subOrderId, subOrderId),
            eq(schema.shipments.direction, 'FORWARD'),
          ),
        )
        .limit(1)
        .for('update');
      if (shipment?.shippingStatus !== 'RETURNED') {
        throw new BadRequestException(
          'Kiện hàng chưa được đơn vị vận chuyển chuyển hoàn về cửa hàng.',
        );
      }
      if (shipment.returnReceivedAt !== null) {
        throw new BadRequestException('Cửa hàng đã xác nhận nhận lại kiện hàng này.');
      }

      const now = new Date();
      await releaseReservations(tx, subOrderId, {
        restock: condition === 'RESELLABLE',
        reason: condition === 'RESELLABLE' ? 'RTO_RETURNED' : 'RTO_DISCARDED',
        now,
      });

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
        .set({ returnReceivedAt: now, returnCondition: condition, updatedAt: now })
        .where(eq(schema.shipments.id, shipment.id));

      // No cancel_initiator: a parcel the buyer did not take is nobody's
      // cancellation decision and must not count against the vendor (Q33).
      const [updated] = await tx
        .update(schema.subOrders)
        .set({ status: 'RETURNED', updatedAt: now })
        .where(eq(schema.subOrders.id, subOrderId))
        .returning();
      if (!updated) throw new Error('Không thể cập nhật đơn hàng con.');

      await tx.insert(schema.orderStateHistory).values({
        orderId: subOrder.orderId,
        subOrderId: subOrder.id,
        buyerId: subOrder.buyerId,
        vendorId: subOrder.vendorId,
        entityType: 'SUB_ORDER',
        fromStatus: subOrder.status,
        toStatus: 'RETURNED',
        actorType: 'VENDOR',
        reason:
          condition === 'RESELLABLE'
            ? `Hợp tác xã đã nhận lại kiện chuyển hoàn ${shipment.trackingCode}, hàng còn bán được, đã cộng lại tồn kho`
            : `Hợp tác xã đã nhận lại kiện chuyển hoàn ${shipment.trackingCode}, hàng phải huỷ bỏ`,
      });

      await recomputeOrderAfterReturn(tx, subOrder.orderId, now);
      return updated;
    });
  }
}

/** Puts reserved stock back (or not) and marks the reservations released. */
export async function releaseReservations(
  tx: Tx,
  subOrderId: string,
  options: { restock: boolean; reason: string; now: Date },
): Promise<void> {
  const reservations = await tx
    .select()
    .from(schema.stockReservations)
    .where(
      and(
        eq(schema.stockReservations.subOrderId, subOrderId),
        inArray(schema.stockReservations.status, ['ACTIVE', 'CONSUMED']),
      ),
    )
    .for('update');

  if (options.restock) {
    for (const reservation of reservations) {
      await tx
        .update(schema.productVariants)
        .set({
          stockQuantity: sql`${schema.productVariants.stockQuantity} + ${reservation.quantity}`,
          updatedAt: options.now,
        })
        .where(eq(schema.productVariants.id, reservation.variantId));
    }
  }

  if (reservations.length > 0) {
    await tx
      .update(schema.stockReservations)
      .set({
        status: 'RELEASED',
        releasedAt: options.now,
        releaseReason: options.reason,
        updatedAt: options.now,
      })
      .where(
        inArray(
          schema.stockReservations.id,
          reservations.map((r) => r.id),
        ),
      );
  }
}

/**
 * The master order once a package came back: every package returned or
 * cancelled ends the order (`REFUNDED` when it was paid online, `CANCELLED`
 * for COD); some delivered and some not is `PARTIALLY_COMPLETED`.
 */
export async function recomputeOrderAfterReturn(tx: Tx, orderId: string, now: Date): Promise<void> {
  const [order] = await tx
    .select()
    .from(schema.orders)
    .where(eq(schema.orders.id, orderId))
    .limit(1);
  if (!order) return;

  const siblings = await tx
    .select({ status: schema.subOrders.status })
    .from(schema.subOrders)
    .where(eq(schema.subOrders.orderId, orderId));
  const ended = (s: schema.SubOrderStatus) => s === 'RETURNED' || s === 'CANCELLED';
  const kept = (s: schema.SubOrderStatus) => s === 'DELIVERED' || s === 'COMPLETED';

  let next: schema.Order['status'] = order.status;
  if (siblings.every((s) => ended(s.status))) {
    next = order.selectedPaymentMethod === 'COD' ? 'CANCELLED' : 'REFUNDED';
  } else if (
    siblings.every((s) => ended(s.status) || kept(s.status)) &&
    siblings.some((s) => kept(s.status))
  ) {
    next = 'PARTIALLY_COMPLETED';
  }

  if (next !== order.status) {
    await tx
      .update(schema.orders)
      .set({ status: next, updatedAt: now })
      .where(eq(schema.orders.id, orderId));
  }
}
