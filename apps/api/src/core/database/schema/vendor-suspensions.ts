import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { users } from './users.js';
import { vendors } from './vendors.js';

/** `AUTO` is deliberately absent: automatic suspension is a later wave (Q32). */
export type VendorSuspensionSource = 'MANUAL';

/**
 * A platform admin's manual suspension of a vendor (plan/09 Q32). The storefront
 * hides the vendor's products through `vendors.operational_status = 'OFFLINE'`;
 * this table records who, why, and the earliest moment the suspension may be
 * lifted. An open row (`lifted_at IS NULL`) blocks `READY_FOR_SALE`.
 */
export const vendorSuspensions = pgTable(
  'vendor_suspensions',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),

    reason: text('reason').notNull(),

    source: text('source').$type<VendorSuspensionSource>().notNull().default('MANUAL'),

    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),

    minLiftedAt: timestamp('min_lifted_at', { withTimezone: true }).notNull(),

    liftedAt: timestamp('lifted_at', { withTimezone: true }),

    liftedByUserId: uuid('lifted_by_user_id').references(() => users.id, { onDelete: 'restrict' }),

    liftNote: text('lift_note'),

    createdByUserId: uuid('created_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_vendor_suspensions_reason', sql`length(btrim(${table.reason})) > 0`),
    check('ck_vendor_suspensions_source', sql`${table.source} IN ('MANUAL')`),
    check(
      'ck_vendor_suspensions_min_duration',
      sql`${table.minLiftedAt} >= ${table.startsAt} + interval '7 days'`,
    ),
    check(
      'ck_vendor_suspensions_lift_after_min',
      sql`${table.liftedAt} IS NULL OR ${table.liftedAt} >= ${table.minLiftedAt}`,
    ),
    check(
      'ck_vendor_suspensions_lift_actor',
      sql`(${table.liftedAt} IS NULL) = (${table.liftedByUserId} IS NULL)`,
    ),
    uniqueIndex('uq_vendor_suspensions_open_vendor')
      .on(table.vendorId)
      .where(sql`${table.liftedAt} IS NULL`),
    index('idx_vendor_suspensions_vendor_starts').on(table.vendorId, table.startsAt),
    index('idx_vendor_suspensions_created_by').on(table.createdByUserId),
    index('idx_vendor_suspensions_lifted_by').on(table.liftedByUserId),
  ],
);

export type VendorSuspension = typeof vendorSuspensions.$inferSelect;
export type NewVendorSuspension = typeof vendorSuspensions.$inferInsert;
