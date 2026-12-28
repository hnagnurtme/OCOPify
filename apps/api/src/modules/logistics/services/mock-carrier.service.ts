import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  ListShipmentsQueryDto,
  ReviewCancelRequestDto,
  UpdateShipmentStatusDto,
} from '@/modules/logistics/dto/logistics.dto.js';
import { enqueueOrderCancelledEmail } from '@/modules/logistics/order-cancelled-email.js';
import {
  FinancialLedgerService,
  openRtoRefund,
  settleCancelRefund,
} from '@/modules/payments/index.js';
import {
  deriveOrderCodeFromSubOrderCode,
  insertOrderLifecycleNotification,
} from '@/modules/user-profile/index.js';

export type EnrichedShipment = schema.Shipment & {
  orderCode: string;
  paymentMethod: schema.Order['selectedPaymentMethod'];
  subOrderCode: string;
  subOrderStatus: schema.SubOrderStatus;
  vendorName: string;
};

/**
 * Prefix `CheckoutService.cancelOrder` writes into `sub_orders.cancel_reason`
 * while a buyer's cancellation request waits for the shop. It is the only
 * marker of a pending request, so nothing else may write it.
 */
export const BUYER_CANCEL_REQUEST_PREFIX = '[YÊU CẦU HỦY]';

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
 * Spec 7.2 (DR-0057 A1): the third failed attempt sends the parcel back. GHN
 * does this itself; the simulator has to as well, or a parcel can bounce
 * between `OUT_FOR_DELIVERY` and `DELIVERY_FAILED` forever.
 */
export const MAX_DELIVERY_ATTEMPTS = 3;

const VALID_TRANSITIONS: Record<schema.ShippingStatus, schema.ShippingStatus[]> = {
  READY_TO_PICK: ['PICKED', 'CANCELLED'],
  PICKED: ['IN_TRANSIT', 'DELIVERY_FAILED'],
  IN_TRANSIT: ['OUT_FOR_DELIVERY', 'DELIVERY_FAILED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['OUT_FOR_DELIVERY', 'RETURNING'],
  RETURNING: ['RETURNED'],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
};

@Injectable()
export class MockCarrierService {
  private readonly logger = new Logger(MockCarrierService.name);

  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(FinancialLedgerService) private readonly ledgerService: FinancialLedgerService,
  ) {}

  /**
   * Cập nhật trạng thái vận chuyển và thu tiền COD (sử dụng bởi Bưu tá giả lập / Mock Carrier)
   */
  async updateShipmentStatus(
    shipmentId: string,
    dto: UpdateShipmentStatusDto,
  ): Promise<schema.Shipment> {
    return this.txManager.runAsAdmin('logistics-update-shipment-status', async (tx) => {
      const [shipment] = await tx
        .select()
        .from(schema.shipments)
        .where(eq(schema.shipments.id, shipmentId))
        .limit(1);

      if (!shipment) {
        throw new NotFoundException(`Không tìm thấy vận đơn vận chuyển ${shipmentId}`);
      }

      const currentStatus = shipment.shippingStatus;
      const requestedStatus = dto.shippingStatus;

      // Kiểm tra chuyển đổi trạng thái hợp lệ
      if (currentStatus !== requestedStatus) {
        const allowed = VALID_TRANSITIONS[currentStatus];
        if (!allowed.includes(requestedStatus)) {
          throw new BadRequestException(
            `Không thể chuyển trạng thái vận chuyển từ "${currentStatus}" sang "${requestedStatus}". Các trạng thái hợp lệ: ${allowed.join(', ') || 'Không có'}`,
          );
        }
      }

      const [subOrder] = await tx
        .select()
        .from(schema.subOrders)
        .where(eq(schema.subOrders.id, shipment.subOrderId))
        .limit(1);

      if (!subOrder) {
        throw new NotFoundException(`Không tìm thấy đơn hàng con liên kết ${shipment.subOrderId}`);
      }

      const [order] = await tx
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, shipment.orderId))
        .limit(1);

      if (!order) {
        throw new NotFoundException(`Không tìm thấy đơn hàng tổng ${shipment.orderId}`);
      }

      const now = new Date();
      const isForward = shipment.direction === 'FORWARD';
      const isFailed = requestedStatus === 'DELIVERY_FAILED';

      const attempts = [...(shipment.deliveryAttempts ?? [])];
      if (isFailed) {
        attempts.push({
          attemptNo: attempts.length + 1,
          occurredAt: now.toISOString(),
          reason: dto.failureReason ?? 'Giao hàng không thành công',
        });
      }
      const targetStatus: schema.ShippingStatus =
        isFailed && isForward && attempts.length >= MAX_DELIVERY_ATTEMPTS
          ? 'RETURNING'
          : requestedStatus;
      const isDelivered = targetStatus === 'DELIVERED';
      const isReturned = targetStatus === 'RETURNED';

      let nextCodStatus = shipment.codStatus;
      let codCollectedAt = shipment.codCollectedAt;

      if (isDelivered) {
        if (shipment.codAmountMinor > 0) {
          nextCodStatus = dto.codCollected === false ? 'FAILED' : 'COLLECTED';
          codCollectedAt = nextCodStatus === 'COLLECTED' ? now : null;
        }
      } else if (isReturned) {
        if (shipment.codAmountMinor > 0) {
          nextCodStatus = 'FAILED';
        }
      }

      // Cập nhật shipment
      const [updatedShipment] = await tx
        .update(schema.shipments)
        .set({
          shippingStatus: targetStatus,
          codStatus: nextCodStatus,
          codCollectedAt,
          deliveredAt: isDelivered ? now : shipment.deliveredAt,
          returnedAt: isReturned ? now : shipment.returnedAt,
          deliveryAttempts: attempts,
          carrierNotes: dto.notes ?? shipment.carrierNotes,
          updatedAt: now,
        })
        .where(eq(schema.shipments.id, shipmentId))
        .returning();

      if (!updatedShipment) {
        throw new Error('Không thể cập nhật vận đơn.');
      }

      // A retrieval waybill (DR-0057 B2) moves goods back to the vendor; the
      // dispute desk follows it (`DisputesJob`). It never drives the sub-order.
      if (!isForward) {
        return updatedShipment;
      }

      // Nếu DELIVERED và đã thu tiền COD -> Ghi nhận bút toán Sổ cái Carrier Receivable -> COD Clearing
      if (isDelivered && nextCodStatus === 'COLLECTED' && shipment.codAmountMinor > 0) {
        await this.ledgerService.recordCodCollectedByCarrier(tx, {
          order,
          subOrder,
          shipment: updatedShipment,
          codAmountMinor: shipment.codAmountMinor,
        });
      }

      // Cập nhật Sub-order status
      if (isDelivered) {
        await tx
          .update(schema.subOrders)
          .set({
            status: 'DELIVERED',
            deliveredAt: now,
            updatedAt: now,
          })
          .where(eq(schema.subOrders.id, subOrder.id));
      } else if (isReturned) {
        // DR-0057 A2/A3: the parcel is back, but the sub-order closes only when
        // the vendor confirms receipt (`ShipmentReturnsService`). A prepaid
        // parcel's refund opens now and waits for the RTO verdict.
        await openRtoRefund(tx, { order, subOrder, now });
      } else if (targetStatus === 'IN_TRANSIT' || targetStatus === 'OUT_FOR_DELIVERY') {
        if (
          subOrder.status === 'AWAITING_CONFIRMATION' ||
          subOrder.status === 'CONFIRMED' ||
          subOrder.status === 'PACKING'
        ) {
          await tx
            .update(schema.subOrders)
            .set({
              status: 'SHIPPING',
              updatedAt: now,
            })
            .where(eq(schema.subOrders.id, subOrder.id));
        }
      }

      // Cập nhật Master Order status (Aggregator)
      const siblingSubOrders = await tx
        .select({ id: schema.subOrders.id, status: schema.subOrders.status })
        .from(schema.subOrders)
        .where(eq(schema.subOrders.orderId, order.id));

      const statuses = siblingSubOrders.map((s) =>
        s.id === subOrder.id && isDelivered ? 'DELIVERED' : s.status,
      );
      const allCompleted = statuses.every((s) => s === 'COMPLETED');
      const allCancelled = statuses.every((s) => s === 'CANCELLED');
      const hasDelivered = statuses.some((s) => s === 'DELIVERED' || s === 'COMPLETED');
      const hasCancelled = statuses.some((s) => s === 'CANCELLED');

      let nextOrderStatus = order.status;
      if (allCompleted) {
        nextOrderStatus = 'COMPLETED';
      } else if (allCancelled) {
        nextOrderStatus = 'CANCELLED';
      } else if (hasDelivered && hasCancelled) {
        nextOrderStatus = 'PARTIALLY_COMPLETED';
      }

      if (nextOrderStatus !== order.status) {
        await tx
          .update(schema.orders)
          .set({
            status: nextOrderStatus,
            updatedAt: now,
          })
          .where(eq(schema.orders.id, order.id));
      }

      if (targetStatus === 'PICKED') {
        await insertOrderLifecycleNotification(tx, {
          userId: subOrder.buyerId,
          orderCode: order.orderCode,
          subOrderCode: subOrder.subOrderCode,
          event: 'ORDER_SHIPPING',
          trackingCode: updatedShipment.trackingCode,
        });
      } else if (targetStatus === 'OUT_FOR_DELIVERY') {
        await insertOrderLifecycleNotification(tx, {
          userId: subOrder.buyerId,
          orderCode: order.orderCode,
          subOrderCode: subOrder.subOrderCode,
          event: 'ORDER_OUT_FOR_DELIVERY',
          trackingCode: updatedShipment.trackingCode,
        });
      } else if (isDelivered) {
        await insertOrderLifecycleNotification(tx, {
          userId: subOrder.buyerId,
          orderCode: order.orderCode,
          subOrderCode: subOrder.subOrderCode,
          event: 'ORDER_DELIVERED',
          trackingCode: updatedShipment.trackingCode,
        });
      } else if (targetStatus === 'DELIVERY_FAILED') {
        await insertOrderLifecycleNotification(tx, {
          userId: subOrder.buyerId,
          orderCode: order.orderCode,
          subOrderCode: subOrder.subOrderCode,
          event: 'ORDER_DELIVERY_FAILED',
          reason: dto.failureReason ?? null,
          referenceId: `${subOrder.subOrderCode}:DELIVERY_FAILED:${String(attempts.length)}`,
        });
      } else if (targetStatus === 'RETURNING' && currentStatus !== 'RETURNING') {
        await insertOrderLifecycleNotification(tx, {
          userId: subOrder.buyerId,
          orderCode: order.orderCode,
          subOrderCode: subOrder.subOrderCode,
          event: 'ORDER_RETURNING',
        });
      }

      return updatedShipment;
    });
  }

  /**
   * Danh sách toàn bộ kiện hàng vận chuyển
   */
  async listShipments(query: ListShipmentsQueryDto): Promise<EnrichedShipment[]> {
    return this.txManager.runAsAdmin('logistics-list-shipments', async (tx) => {
      const page = query.page;
      const limit = query.limit;
      const offset = (page - 1) * limit;

      const conditions = [];
      if (query.status) {
        conditions.push(eq(schema.shipments.shippingStatus, query.status));
      }
      if (query.carrierCode) {
        conditions.push(eq(schema.shipments.carrierCode, query.carrierCode));
      }

      const rows = await tx
        .select({
          shipment: schema.shipments,
          orderCode: schema.orders.orderCode,
          paymentMethod: schema.orders.selectedPaymentMethod,
          subOrderCode: schema.subOrders.subOrderCode,
          subOrderStatus: schema.subOrders.status,
          vendorName: schema.vendors.name,
        })
        .from(schema.shipments)
        .innerJoin(schema.orders, eq(schema.shipments.orderId, schema.orders.id))
        .innerJoin(schema.subOrders, eq(schema.shipments.subOrderId, schema.subOrders.id))
        .innerJoin(schema.vendors, eq(schema.shipments.vendorId, schema.vendors.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(schema.shipments.createdAt))
        .limit(limit)
        .offset(offset);

      return rows.map((r) => ({
        ...r.shipment,
        orderCode: r.orderCode,
        paymentMethod: r.paymentMethod,
        subOrderCode: r.subOrderCode,
        subOrderStatus: r.subOrderStatus,
        vendorName: r.vendorName,
      }));
    });
  }

  /**
   * HTX xác nhận đơn hàng (Dành cho Dev / Test Simulator khi chưa có Vendor Portal)
   */
  async confirmSubOrder(subOrderId: string): Promise<schema.SubOrder> {
    return this.txManager.runAsAdmin('vendor-confirm-sub-order', async (tx) => {
      const [subOrder] = await tx
        .select()
        .from(schema.subOrders)
        .where(eq(schema.subOrders.id, subOrderId))
        .limit(1);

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
        reason: 'Hợp tác xã xác nhận đơn hàng (Dev Simulator)',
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
    dto: ReviewCancelRequestDto,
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
