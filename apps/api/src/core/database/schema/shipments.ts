import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { carrierReconciliations } from './carrier-reconciliations.js';
import { orders } from './orders.js';
import { subOrders } from './sub-orders.js';
import { vendors } from './vendors.js';

export type ShippingStatus =
  | 'READY_TO_PICK'
  | 'PICKED'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'DELIVERY_FAILED'
  | 'RETURNING'
  | 'RETURNED'
  | 'CANCELLED';

export type CodCollectionStatus = 'UNCOLLECTED' | 'COLLECTED' | 'FAILED';

/**
 * FORWARD carries the goods to the buyer; RETURN is the dispute desk's
 * retrieval waybill back to the vendor (DR-0057, migration 0051). A forward
 * waybill that fails delivery stays FORWARD while it travels back (RTO).
 */
export type ShipmentDirection = 'FORWARD' | 'RETURN';

/** What the vendor found when the goods came back (DR-0057 A2, B3, B4). */
export type ShipmentReturnCondition = 'RESELLABLE' | 'DISCARDED' | 'MISMATCH';

export interface ShipmentAddressSnapshot {
  name: string;
  phone: string;
  addressLine: string;
  wardName: string;
  districtName?: string | null | undefined;
  provinceName: string;
  fullAddressText: string;
}

export const shipments = pgTable(
  'shipments',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    subOrderId: uuid('sub_order_id')
      .notNull()
      .references(() => subOrders.id, { onDelete: 'restrict' }),

    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),

    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),

    carrierCode: text('carrier_code').notNull(),

    direction: text('direction').$type<ShipmentDirection>().notNull().default('FORWARD'),

    trackingCode: text('tracking_code').notNull(),

    shippingStatus: text('shipping_status')
      .$type<ShippingStatus>()
      .notNull()
      .default('READY_TO_PICK'),

    codStatus: text('cod_status').$type<CodCollectionStatus>().notNull().default('UNCOLLECTED'),

    codAmountMinor: bigint('cod_amount_minor', { mode: 'number' }).notNull().default(0),

    shippingFeeMinor: bigint('shipping_fee_minor', { mode: 'number' }).notNull().default(0),

    weightGrams: integer('weight_grams').notNull().default(500),

    reconciliationId: uuid('reconciliation_id').references(() => carrierReconciliations.id, {
      onDelete: 'set null',
    }),

    codCollectedAt: timestamp('cod_collected_at', { withTimezone: true }),

    deliveredAt: timestamp('delivered_at', { withTimezone: true }),

    /** The carrier finished bringing the parcel back to the vendor. */
    returnedAt: timestamp('returned_at', { withTimezone: true }),

    /** The vendor confirmed receipt of the returned parcel. */
    returnReceivedAt: timestamp('return_received_at', { withTimezone: true }),

    returnCondition: text('return_condition').$type<ShipmentReturnCondition>(),

    senderAddressSnapshot: jsonb('sender_address_snapshot')
      .$type<ShipmentAddressSnapshot>()
      .notNull(),

    recipientAddressSnapshot: jsonb('recipient_address_snapshot')
      .$type<ShipmentAddressSnapshot>()
      .notNull(),

    carrierNotes: text('carrier_notes'),

    deliveryAttempts: jsonb('delivery_attempts')
      .$type<{ attemptNo: number; occurredAt: string; reason: string }[]>()
      .default([]),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_shipments_shipping_status',
      sql`${table.shippingStatus} IN ('READY_TO_PICK', 'PICKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED', 'RETURNING', 'RETURNED', 'CANCELLED')`,
    ),
    check(
      'ck_shipments_cod_status',
      sql`${table.codStatus} IN ('UNCOLLECTED', 'COLLECTED', 'FAILED')`,
    ),
    check(
      'ck_shipments_amounts_non_negative',
      sql`${table.codAmountMinor} >= 0 AND ${table.shippingFeeMinor} >= 0 AND ${table.weightGrams} >= 0`,
    ),
    check('ck_shipments_direction', sql`${table.direction} IN ('FORWARD', 'RETURN')`),
    check(
      'ck_shipments_return_condition',
      sql`${table.returnCondition} IS NULL OR ${table.returnCondition} IN ('RESELLABLE', 'DISCARDED', 'MISMATCH')`,
    ),
    check(
      'ck_shipments_return_received',
      sql`(${table.returnReceivedAt} IS NULL) = (${table.returnCondition} IS NULL)`,
    ),
    uniqueIndex('uq_shipments_tracking_code').on(table.trackingCode),
    uniqueIndex('uq_shipments_forward_sub_order')
      .on(table.subOrderId)
      .where(sql`${table.direction} = 'FORWARD'`),
    // Target of composite FKs that pin a row to the shipment's vendor (0041).
    uniqueIndex('uq_shipments_id_vendor').on(table.id, table.vendorId),
    index('idx_shipments_sub_order_id').on(table.subOrderId),
    index('idx_shipments_order_id').on(table.orderId),
    index('idx_shipments_vendor_id').on(table.vendorId),
    index('idx_shipments_carrier_shipping_status').on(table.carrierCode, table.shippingStatus),
    index('idx_shipments_cod_status').on(table.codStatus),
    index('idx_shipments_reconciliation_id').on(table.reconciliationId),
  ],
);

export type Shipment = typeof shipments.$inferSelect;
export type NewShipment = typeof shipments.$inferInsert;
