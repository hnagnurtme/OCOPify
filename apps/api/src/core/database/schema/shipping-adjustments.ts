import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { shipments } from './shipments.js';
import { subOrders } from './sub-orders.js';
import { users } from './users.js';
import { vendors } from './vendors.js';

export type ShippingAdjustmentStatus = 'PENDING' | 'DEDUCTED' | 'DISPUTED' | 'WAIVED';

/**
 * The carrier billed a different weight or size than declared (plan/10 step
 * 3d, migration 0041, Figma 504:51006). One per shipment.
 * `adjustmentMinor = actualFeeMinor - declaredFeeMinor`, may be negative.
 * Admin writes; a vendor reads its own rows.
 */
export const shippingAdjustments = pgTable(
  'shipping_adjustments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shipmentId: uuid('shipment_id').notNull(),
    subOrderId: uuid('sub_order_id').notNull(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    declaredWeightGrams: integer('declared_weight_grams').notNull(),
    actualWeightGrams: integer('actual_weight_grams').notNull(),
    declaredLengthMm: integer('declared_length_mm'),
    declaredWidthMm: integer('declared_width_mm'),
    declaredHeightMm: integer('declared_height_mm'),
    actualLengthMm: integer('actual_length_mm'),
    actualWidthMm: integer('actual_width_mm'),
    actualHeightMm: integer('actual_height_mm'),
    declaredFeeMinor: bigint('declared_fee_minor', { mode: 'number' }).notNull(),
    actualFeeMinor: bigint('actual_fee_minor', { mode: 'number' }).notNull(),
    adjustmentMinor: bigint('adjustment_minor', { mode: 'number' }).notNull(),
    currencyCode: char('currency_code', { length: 3 }).notNull().default('VND'),
    status: text('status').$type<ShippingAdjustmentStatus>().notNull().default('PENDING'),
    disputeNote: text('dispute_note'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'fk_shipping_adjustments_shipment_vendor',
      columns: [table.shipmentId, table.vendorId],
      foreignColumns: [shipments.id, shipments.vendorId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_shipping_adjustments_sub_order_vendor',
      columns: [table.subOrderId, table.vendorId],
      foreignColumns: [subOrders.id, subOrders.vendorId],
    }).onDelete('restrict'),
    check(
      'ck_shipping_adjustments_status',
      sql`${table.status} IN ('PENDING', 'DEDUCTED', 'DISPUTED', 'WAIVED')`,
    ),
    check(
      'ck_shipping_adjustments_measures',
      sql`${table.declaredWeightGrams} >= 0 AND ${table.actualWeightGrams} >= 0 AND coalesce(${table.declaredLengthMm}, 0) >= 0 AND coalesce(${table.declaredWidthMm}, 0) >= 0 AND coalesce(${table.declaredHeightMm}, 0) >= 0 AND coalesce(${table.actualLengthMm}, 0) >= 0 AND coalesce(${table.actualWidthMm}, 0) >= 0 AND coalesce(${table.actualHeightMm}, 0) >= 0`,
    ),
    check(
      'ck_shipping_adjustments_fees',
      sql`${table.declaredFeeMinor} >= 0 AND ${table.actualFeeMinor} >= 0 AND ${table.adjustmentMinor} = ${table.actualFeeMinor} - ${table.declaredFeeMinor}`,
    ),
    check(
      'ck_shipping_adjustments_resolution',
      sql`(${table.resolvedAt} IS NULL) = (${table.resolvedByUserId} IS NULL) AND ((${table.status} IN ('DEDUCTED', 'WAIVED')) = (${table.resolvedAt} IS NOT NULL))`,
    ),
    check(
      'ck_shipping_adjustments_dispute_note',
      sql`${table.status} <> 'DISPUTED' OR length(btrim(coalesce(${table.disputeNote}, ''))) > 0`,
    ),
    uniqueIndex('uq_shipping_adjustments_shipment').on(table.shipmentId),
    index('idx_shipping_adjustments_vendor_status').on(table.vendorId, table.status),
    index('idx_shipping_adjustments_status_created').on(table.status, table.createdAt),
    index('idx_shipping_adjustments_sub_order').on(table.subOrderId),
    index('idx_shipping_adjustments_created_by').on(table.createdByUserId),
    index('idx_shipping_adjustments_resolved_by')
      .on(table.resolvedByUserId)
      .where(sql`${table.resolvedByUserId} IS NOT NULL`),
  ],
);

export type ShippingAdjustment = typeof shippingAdjustments.$inferSelect;
export type NewShippingAdjustment = typeof shippingAdjustments.$inferInsert;
