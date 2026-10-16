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

import { type VoucherDiscountType } from './vendor-vouchers.js';

export type PlatformVoucherScope = 'ORDER_DISCOUNT' | 'SHIPPING_DISCOUNT';

export const platformVouchers = pgTable(
  'platform_vouchers',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    code: text('code').notNull(),

    title: text('title').notNull(),

    description: text('description'),

    voucherScope: text('voucher_scope')
      .$type<PlatformVoucherScope>()
      .notNull()
      .default('ORDER_DISCOUNT'),

    discountType: text('discount_type')
      .$type<VoucherDiscountType>()
      .notNull()
      .default('FIXED_AMOUNT'),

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
      'ck_platform_vouchers_scope',
      sql`${table.voucherScope} IN ('ORDER_DISCOUNT', 'SHIPPING_DISCOUNT')`,
    ),
    check(
      'ck_platform_vouchers_discount_type',
      sql`${table.discountType} IN ('PERCENTAGE', 'FIXED_AMOUNT')`,
    ),
    check('ck_platform_vouchers_discount_value', sql`${table.discountValue} > 0`),
    check('ck_platform_vouchers_min_order', sql`${table.minOrderValueMinor} >= 0`),
    check('ck_platform_vouchers_used_count', sql`${table.usedCount} >= 0`),
    check('ck_platform_vouchers_validity_window', sql`${table.expiresAt} > ${table.startsAt}`),

    uniqueIndex('uq_platform_vouchers_code')
      .on(table.code)
      .where(sql`${table.deletedAt} IS NULL`),

    index('idx_platform_vouchers_active').on(table.isActive, table.expiresAt),
  ],
);

export type PlatformVoucher = typeof platformVouchers.$inferSelect;
export type NewPlatformVoucher = typeof platformVouchers.$inferInsert;
