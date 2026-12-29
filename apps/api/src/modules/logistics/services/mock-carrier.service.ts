import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  ListShipmentsQueryDto,
  UpdateShipmentStatusDto,
} from '@/modules/logistics/dto/logistics.dto.js';
import {
  FinancialLedgerService,
  openRtoRefund,
  VENDOR_REVIEW_WINDOW_MS,
} from '@/modules/payments/index.js';
import {
  insertOrderLifecycleNotification,
  insertVendorNotification,
} from '@/modules/user-profile/index.js';

export type EnrichedShipment = schema.Shipment & {
  orderCode: string;
  paymentMethod: schema.Order['selectedPaymentMethod'];
  subOrderCode: string;
  subOrderStatus: schema.SubOrderStatus;
  vendorName: string;
};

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

/** Steps that bring the parcel closer to the buyer. The rest bring it back. */
const TOWARDS_BUYER: readonly schema.ShippingStatus[] = [
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

const STEP_LABELS: Record<schema.ShippingStatus, string> = {
  READY_TO_PICK: 'chờ lấy hàng',
  PICKED: 'đã lấy hàng',
  IN_TRANSIT: 'đang trung chuyển',
  OUT_FOR_DELIVERY: 'đang giao',
  DELIVERED: 'đã giao thành công',
  DELIVERY_FAILED: 'giao không thành công',
  RETURNING: 'đang chuyển hoàn',
  RETURNED: 'đã hoàn về gian hàng',
  CANCELLED: 'đã hủy vận đơn',
};

const isPaidFor = (order: schema.Order): boolean =>
  order.selectedPaymentMethod === 'COD' || order.paidAt !== null;

/**
 * DR-0068: the courier only carries what the shop handed over, and only
 * delivers an order that is live and paid for (or COD). A parcel already on the
 * road when its order dies can still fail and go back to the shop.
 */
function assertCourierMayMove(
  shipment: schema.Shipment,
  subOrder: schema.SubOrder,
  order: schema.Order,
  requested: schema.ShippingStatus,
): void {
  if (shipment.direction !== 'FORWARD') return;

  if (shipment.shippingStatus === 'READY_TO_PICK') {
    throw new BadRequestException(
      'Gian hàng chưa bàn giao kiện hàng này. Gian hàng cần xác nhận, đóng gói và bàn giao trước.',
    );
  }
  if (!TOWARDS_BUYER.includes(requested)) return;

  if (subOrder.status !== 'SHIPPING') {
    throw new BadRequestException(
      `Đơn hàng con đang ở trạng thái "${subOrder.status}", không thể giao tiếp.`,
    );
  }
  if (!isPaidFor(order)) {
    throw new BadRequestException('Đơn hàng trả trước chưa được thanh toán, không thể giao.');
  }
}

function describeStep(
  shipment: schema.Shipment,
  status: schema.ShippingStatus,
  failureReason: string | undefined,
): string {
  const parcel = shipment.direction === 'FORWARD' ? 'Vận đơn' : 'Vận đơn thu hồi';
  const detail = failureReason === undefined ? '' : `: ${failureReason}`;
  return `${parcel} ${shipment.trackingCode} ${STEP_LABELS[status]}${detail} (simulator bưu tá)`;
}

@Injectable()
export class MockCarrierService {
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
    actorId: string,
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

      // A repeated report changes nothing: a second DELIVERED must not post the
      // COD entry twice or reopen a completed sub-order.
      if (currentStatus === requestedStatus) return shipment;

      const allowed = VALID_TRANSITIONS[currentStatus];
      if (!allowed.includes(requestedStatus)) {
        throw new BadRequestException(
          `Không thể chuyển trạng thái vận chuyển từ "${currentStatus}" sang "${requestedStatus}". Các trạng thái hợp lệ: ${allowed.join(', ') || 'Không có'}`,
        );
      }

      const [subOrder] = await tx
        .select()
        .from(schema.subOrders)
        .where(eq(schema.subOrders.id, shipment.subOrderId))
        .limit(1)
        .for('update');

      if (!subOrder) {
        throw new NotFoundException(`Không tìm thấy đơn hàng con liên kết ${shipment.subOrderId}`);
      }

      const [order] = await tx
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.id, shipment.orderId))
        .limit(1)
        .for('update');

      if (!order) {
        throw new NotFoundException(`Không tìm thấy đơn hàng tổng ${shipment.orderId}`);
      }

      assertCourierMayMove(shipment, subOrder, order, requestedStatus);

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
        .where(
          and(
            eq(schema.shipments.id, shipmentId),
            // The row was read before the locks above; a request that moved it
            // in between wins.
            eq(schema.shipments.shippingStatus, currentStatus),
          ),
        )
        .returning();

      if (!updatedShipment) {
        throw new ConflictException('Vận đơn vừa được cập nhật bởi thao tác khác. Hãy tải lại.');
      }

      await tx.insert(schema.orderStateHistory).values({
        orderId: order.id,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        buyerId: subOrder.buyerId,
        entityType: 'SUB_ORDER',
        fromStatus: subOrder.status,
        toStatus: isForward && isDelivered ? 'DELIVERED' : subOrder.status,
        actorType: 'ADMIN',
        actorId,
        reason: describeStep(
          updatedShipment,
          targetStatus,
          isFailed ? dto.failureReason : undefined,
        ),
      });

      // A retrieval waybill (DR-0057 B2) moves goods back to the vendor; the
      // dispute desk follows it (`DisputesJob`). It never drives the sub-order.
      if (!isForward) {
        if (isDelivered) {
          await insertVendorNotification(tx, subOrder.vendorId, {
            event: 'RETRIEVAL_ARRIVED',
            subOrderCode: subOrder.subOrderCode,
            reviewBy: new Date(now.getTime() + VENDOR_REVIEW_WINDOW_MS),
          });
        }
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
        // Nothing to refund when the money never came or the order already closed.
        if (subOrder.status === 'SHIPPING' && isPaidFor(order)) {
          await openRtoRefund(tx, { order, subOrder, now });
        }
        // Only a parcel still on its way waits for the shop to confirm it back.
        if (subOrder.status === 'SHIPPING') {
          await insertVendorNotification(tx, subOrder.vendorId, {
            event: 'RTO_ARRIVED',
            subOrderCode: subOrder.subOrderCode,
          });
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
      const hasEndedUnsold = statuses.some((s) => s === 'CANCELLED' || s === 'RETURNED');

      let nextOrderStatus = order.status;
      if (allCompleted) {
        nextOrderStatus = 'COMPLETED';
      } else if (allCancelled) {
        nextOrderStatus = 'CANCELLED';
      } else if (hasDelivered && hasEndedUnsold) {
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

      if (targetStatus === 'OUT_FOR_DELIVERY') {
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
}
