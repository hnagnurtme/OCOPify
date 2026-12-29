import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, ilike, lte, sql } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';

import type { QueryVendorOrdersDto } from './dto/query-vendor-orders.dto.js';

export interface VendorSubOrderRow {
  subOrder: schema.SubOrder;
  itemCount: number;
  totalQuantity: number;
  shippingStatus: schema.ShippingStatus | null;
  trackingCode: string | null;
  recipientName: string | null;
}

export interface VendorSubOrderPage {
  rows: VendorSubOrderRow[];
  total: number;
}

export interface VendorStatusCount {
  status: schema.SubOrderStatus;
  total: number;
}

/**
 * Every statement here is written for a `vendor`-mode transaction.
 *
 * `WHERE vendor_id = $1` is stated explicitly on each query even though
 * `sub_orders_access_policy` already restricts the rows: the predicate is the
 * first layer and the one that keeps an accidental `runAsAdmin` from turning a
 * list endpoint into a cross-cooperative dump. RLS is the last layer, not the
 * only one (plan/08 §4.1).
 *
 * `orders` is never joined. Vendor mode cannot read that table at all —
 * `orders_access_policy` has an `admin` branch and a `customer` branch and no
 * vendor branch — so a join would silently drop every row. The two things a
 * shop needs from the buyer, the delivery address and the recipient's name,
 * live on `shipments.recipient_address_snapshot`, which vendor mode does read.
 */
@Injectable()
export class VendorOrdersRepository {
  /**
   * A correlated aggregate per sub-order rather than a `GROUP BY` over a join:
   * joining `order_items` and `shipments` in one statement multiplies the item
   * rows by the shipment rows, and the quantity sum comes out inflated.
   */
  private itemAggregates() {
    return {
      itemCount: sql<number>`(
        SELECT COUNT(*)::int FROM ${schema.orderItems}
        WHERE ${schema.orderItems.subOrderId} = ${schema.subOrders.id}
      )`,
      totalQuantity: sql<number>`(
        SELECT COALESCE(SUM(${schema.orderItems.quantity}), 0)::int FROM ${schema.orderItems}
        WHERE ${schema.orderItems.subOrderId} = ${schema.subOrders.id}
      )`,
    };
  }

  private listConditions(vendorId: string, query: QueryVendorOrdersDto) {
    const conditions = [eq(schema.subOrders.vendorId, vendorId)];

    if (query.status !== undefined) {
      conditions.push(eq(schema.subOrders.status, query.status));
    }
    if (query.from !== undefined) {
      conditions.push(gte(schema.subOrders.createdAt, new Date(query.from)));
    }
    if (query.to !== undefined) {
      conditions.push(lte(schema.subOrders.createdAt, new Date(query.to)));
    }
    if (query.search !== undefined) {
      conditions.push(ilike(schema.subOrders.subOrderCode, `%${query.search}%`));
    }

    return and(...conditions);
  }

  async findForVendor(
    vendorId: string,
    query: QueryVendorOrdersDto,
    tx: Tx,
  ): Promise<VendorSubOrderPage> {
    const where = this.listConditions(vendorId, query);
    const order = query.sortOrder === 'asc' ? asc : desc;

    const [rows, [totalRow]] = await Promise.all([
      tx
        .select({
          subOrder: schema.subOrders,
          ...this.itemAggregates(),
          shippingStatus: schema.shipments.shippingStatus,
          trackingCode: schema.shipments.trackingCode,
          recipientName: sql<
            string | null
          >`${schema.shipments.recipientAddressSnapshot} ->> 'name'`,
        })
        .from(schema.subOrders)
        .leftJoin(
          schema.shipments,
          and(
            eq(schema.shipments.subOrderId, schema.subOrders.id),
            eq(schema.shipments.direction, 'FORWARD'),
          ),
        )
        .where(where)
        .orderBy(order(schema.subOrders.createdAt))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
      tx.select({ value: count() }).from(schema.subOrders).where(where),
    ]);

    return { rows, total: totalRow?.value ?? 0 };
  }

  async findOneByCode(
    vendorId: string,
    subOrderCode: string,
    tx: Tx,
  ): Promise<VendorSubOrderRow | null> {
    const [row] = await tx
      .select({
        subOrder: schema.subOrders,
        ...this.itemAggregates(),
        shippingStatus: schema.shipments.shippingStatus,
        trackingCode: schema.shipments.trackingCode,
        recipientName: sql<string | null>`${schema.shipments.recipientAddressSnapshot} ->> 'name'`,
      })
      .from(schema.subOrders)
      .leftJoin(
        schema.shipments,
        and(
          eq(schema.shipments.subOrderId, schema.subOrders.id),
          eq(schema.shipments.direction, 'FORWARD'),
        ),
      )
      .where(
        and(
          eq(schema.subOrders.vendorId, vendorId),
          eq(schema.subOrders.subOrderCode, subOrderCode),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  async findItems(vendorId: string, subOrderId: string, tx: Tx): Promise<schema.OrderItem[]> {
    return tx
      .select()
      .from(schema.orderItems)
      .where(
        and(eq(schema.orderItems.vendorId, vendorId), eq(schema.orderItems.subOrderId, subOrderId)),
      )
      .orderBy(asc(schema.orderItems.createdAt));
  }

  async findShipment(
    vendorId: string,
    subOrderId: string,
    tx: Tx,
  ): Promise<schema.Shipment | null> {
    const [row] = await tx
      .select()
      .from(schema.shipments)
      .where(
        and(
          eq(schema.shipments.vendorId, vendorId),
          eq(schema.shipments.subOrderId, subOrderId),
          eq(schema.shipments.direction, 'FORWARD'),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  /** The latest dispute retrieval waybill of a sub-order (DR-0057 B2), if any. */
  async findRetrievalShipment(
    vendorId: string,
    subOrderId: string,
    tx: Tx,
  ): Promise<schema.Shipment | null> {
    const [row] = await tx
      .select()
      .from(schema.shipments)
      .where(
        and(
          eq(schema.shipments.vendorId, vendorId),
          eq(schema.shipments.subOrderId, subOrderId),
          eq(schema.shipments.direction, 'RETURN'),
        ),
      )
      .orderBy(desc(schema.shipments.createdAt))
      .limit(1);
    return row ?? null;
  }

  async findHistory(
    vendorId: string,
    subOrderId: string,
    tx: Tx,
  ): Promise<schema.OrderStateHistory[]> {
    return tx
      .select()
      .from(schema.orderStateHistory)
      .where(
        and(
          eq(schema.orderStateHistory.vendorId, vendorId),
          eq(schema.orderStateHistory.subOrderId, subOrderId),
        ),
      )
      .orderBy(asc(schema.orderStateHistory.createdAt));
  }

  async countByStatus(vendorId: string, tx: Tx): Promise<VendorStatusCount[]> {
    const rows = await tx
      .select({ status: schema.subOrders.status, total: count() })
      .from(schema.subOrders)
      .where(eq(schema.subOrders.vendorId, vendorId))
      .groupBy(schema.subOrders.status);

    return rows.map((row) => ({ status: row.status, total: row.total }));
  }

  /** `confirm_by_at` already past while the order is still waiting to be confirmed. */
  async countOverdueConfirmations(vendorId: string, now: Date, tx: Tx): Promise<number> {
    const [row] = await tx
      .select({ value: count() })
      .from(schema.subOrders)
      .where(
        and(
          eq(schema.subOrders.vendorId, vendorId),
          eq(schema.subOrders.status, 'AWAITING_CONFIRMATION'),
          lte(schema.subOrders.confirmByAt, now),
        ),
      );

    return row?.value ?? 0;
  }

  /**
   * The one write this module performs itself. `confirmation` and
   * `cancel-review` delegate to `SubOrderLifecycleService` instead, so the status
   * rules behind them stay in a single place (plan/08 §4.1).
   *
   * The `WHERE` repeats both the shop and the status the caller observed, so a
   * second request racing the first updates zero rows rather than stepping the
   * order twice.
   */
  async advanceStatus(
    vendorId: string,
    subOrderId: string,
    from: schema.SubOrderStatus,
    to: schema.SubOrderStatus,
    extra: Partial<Pick<schema.SubOrder, 'shippedAt'>>,
    now: Date,
    tx: Tx,
  ): Promise<schema.SubOrder | null> {
    const [updated] = await tx
      .update(schema.subOrders)
      .set({ status: to, updatedAt: now, ...extra })
      .where(
        and(
          eq(schema.subOrders.id, subOrderId),
          eq(schema.subOrders.vendorId, vendorId),
          eq(schema.subOrders.status, from),
        ),
      )
      .returning();

    return updated ?? null;
  }

  async markShipmentPicked(
    vendorId: string,
    shipmentId: string,
    carrierNotes: string | undefined,
    now: Date,
    tx: Tx,
  ): Promise<schema.Shipment | null> {
    const [updated] = await tx
      .update(schema.shipments)
      .set({
        shippingStatus: 'PICKED',
        updatedAt: now,
        ...(carrierNotes === undefined ? {} : { carrierNotes }),
      })
      .where(
        and(
          eq(schema.shipments.id, shipmentId),
          eq(schema.shipments.vendorId, vendorId),
          eq(schema.shipments.shippingStatus, 'READY_TO_PICK'),
        ),
      )
      .returning();

    return updated ?? null;
  }

  async recordHistory(entry: schema.NewOrderStateHistory, tx: Tx): Promise<void> {
    await tx.insert(schema.orderStateHistory).values(entry);
  }
}
