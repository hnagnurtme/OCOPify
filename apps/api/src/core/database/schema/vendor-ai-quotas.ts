import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';
import { vendors } from './vendors.js';

export type VendorAiPlanCode = 'FREE_STARTER' | 'AI_PACK_30' | 'AI_PACK_100' | 'AI_PACK_300';
export type VendorAiPurchasePlanCode = 'AI_PACK_30' | 'AI_PACK_100' | 'AI_PACK_300';
export type VendorAiPaymentMethod = 'VIETQR';
export type VendorAiPurchaseStatus = 'COMPLETED' | 'PENDING' | 'CANCELLED';

/**
 * Quỹ lượt sử dụng Trợ lý AI (VENDOR_STRATEGIST) của từng Hợp tác xã / Gian hàng.
 */
export const vendorAiQuotas = pgTable(
  'vendor_ai_quotas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .unique('uq_vendor_ai_quotas_vendor_id')
      .references(() => vendors.id, { onDelete: 'restrict' }),
    currentPlanCode: text('current_plan_code')
      .$type<VendorAiPlanCode>()
      .notNull()
      .default('FREE_STARTER'),
    totalGrantedCredits: integer('total_granted_credits').notNull().default(10),
    usedCredits: integer('used_credits').notNull().default(0),
    remainingCredits: integer('remaining_credits').notNull().default(10),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_vendor_ai_quotas_plan_code',
      sql`${table.currentPlanCode} IN ('FREE_STARTER', 'AI_PACK_30', 'AI_PACK_100', 'AI_PACK_300')`,
    ),
    check('ck_vendor_ai_quotas_total_granted', sql`${table.totalGrantedCredits} >= 0`),
    check('ck_vendor_ai_quotas_used', sql`${table.usedCredits} >= 0`),
    check('ck_vendor_ai_quotas_remaining', sql`${table.remainingCredits} >= 0`),
  ],
);

/**
 * Lịch sử hóa đơn mua thêm gói lượt AI qua VietQR của Gian hàng (Độc lập với sổ cái đơn hàng).
 */
export const vendorAiPurchases = pgTable(
  'vendor_ai_purchases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    purchasedByUserId: uuid('purchased_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    planCode: text('plan_code').$type<VendorAiPurchasePlanCode>().notNull(),
    planName: text('plan_name').notNull(),
    creditsAdded: integer('credits_added').notNull(),
    priceMinor: bigint('price_minor', { mode: 'number' }).notNull(),
    currencyCode: char('currency_code', { length: 3 }).notNull().default('VND'),
    paymentMethod: text('payment_method')
      .$type<VendorAiPaymentMethod>()
      .notNull()
      .default('VIETQR'),
    transferReference: text('transfer_reference').notNull(),
    status: text('status').$type<VendorAiPurchaseStatus>().notNull().default('COMPLETED'),
    idempotencyKey: text('idempotency_key').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_vendor_ai_purchases_plan_code',
      sql`${table.planCode} IN ('AI_PACK_30', 'AI_PACK_100', 'AI_PACK_300')`,
    ),
    check('ck_vendor_ai_purchases_payment_method', sql`${table.paymentMethod} IN ('VIETQR')`),
    check(
      'ck_vendor_ai_purchases_status',
      sql`${table.status} IN ('COMPLETED', 'PENDING', 'CANCELLED')`,
    ),
    check('ck_vendor_ai_purchases_credits_positive', sql`${table.creditsAdded} > 0`),
    check('ck_vendor_ai_purchases_price_minor', sql`${table.priceMinor} > 0`),
    uniqueIndex('uq_vendor_ai_purchases_idempotency').on(table.vendorId, table.idempotencyKey),
    index('idx_vendor_ai_purchases_vendor_created').on(table.vendorId, table.createdAt),
  ],
);

export type VendorAiQuota = typeof vendorAiQuotas.$inferSelect;
export type NewVendorAiQuota = typeof vendorAiQuotas.$inferInsert;
export type VendorAiPurchase = typeof vendorAiPurchases.$inferSelect;
export type NewVendorAiPurchase = typeof vendorAiPurchases.$inferInsert;
