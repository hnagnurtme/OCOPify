import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { vendors } from './vendors.js';

export type VoucherDiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT';

export const vendorVouchers = pgTable(
  'vendor_vouchers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    code: text('code').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    discountType: text('discount_type')
      .$type<VoucherDiscountType>()
      .notNull()
      .default('PERCENTAGE'),
    discountValue: integer('discount_value').notNull(),
    minOrderValueMinor: bigint('min_order_value_minor', { mode: 'bigint' })
      .notNull()
      .default(sql`0`),
    maxDiscountMinor: bigint('max_discount_minor', { mode: 'bigint' }),
    usageLimit: integer('usage_limit'),
    usedCount: integer('used_count').notNull().default(0),
    startsAt: timestamp('starts_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'ck_vendor_vouchers_discount_type',
      sql`${table.discountType} IN ('PERCENTAGE', 'FIXED_AMOUNT')`,
    ),
    check('ck_vendor_vouchers_discount_value', sql`${table.discountValue} > 0`),
    check('ck_vendor_vouchers_min_order', sql`${table.minOrderValueMinor} >= 0`),
    check('ck_vendor_vouchers_used_count', sql`${table.usedCount} >= 0`),
    check('ck_vendor_vouchers_validity_window', sql`${table.expiresAt} > ${table.startsAt}`),
    uniqueIndex('uq_vendor_vouchers_vendor_code')
      .on(table.vendorId, table.code)
      .where(sql`${table.deletedAt} IS NULL`),
    index('idx_vendor_vouchers_vendor_id').on(table.vendorId),
    index('idx_vendor_vouchers_active').on(table.vendorId, table.isActive, table.expiresAt),
  ],
);

export type VendorVoucher = typeof vendorVouchers.$inferSelect;
export type NewVendorVoucher = typeof vendorVouchers.$inferInsert;
