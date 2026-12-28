import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { subOrders } from './sub-orders.js';
import { users } from './users.js';
import { vendorApplications } from './vendor-applications.js';
import { vendors } from './vendors.js';

export type PayoutBatchStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PAID' | 'CANCELLED';

export type PayoutItemStatus = 'PENDING' | 'APPROVED' | 'PAID' | 'FAILED' | 'ON_HOLD';

/**
 * One payout period of the finance desk (plan/10 step 3c, migration 0040).
 * `lockedAt` is "khoá số liệu"; APPROVED and PAID require the lock and an
 * approver. Platform staff only (admin-mode RLS).
 */
export const payoutBatches = pgTable(
  'payout_batches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    batchCode: text('batch_code').notNull(),
    periodStart: date('period_start').notNull(),
    periodEnd: date('period_end').notNull(),
    status: text('status').$type<PayoutBatchStatus>().notNull().default('DRAFT'),
    itemCount: integer('item_count').notNull().default(0),
    totalNetMinor: bigint('total_net_minor', { mode: 'number' }).notNull().default(0),
    currencyCode: char('currency_code', { length: 3 }).notNull().default('VND'),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    lockedByUserId: uuid('locked_by_user_id').references(() => users.id, { onDelete: 'restrict' }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    note: text('note'),
    /** `null` when the system drew the batch on a payout day (DR-0066). */
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_payout_batches_status',
      sql`${table.status} IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PAID', 'CANCELLED')`,
    ),
    check('ck_payout_batches_period', sql`${table.periodEnd} >= ${table.periodStart}`),
    check('ck_payout_batches_code', sql`length(btrim(${table.batchCode})) > 0`),
    check('ck_payout_batches_totals', sql`${table.itemCount} >= 0 AND ${table.totalNetMinor} >= 0`),
    check(
      'ck_payout_batches_lock_actor',
      sql`(${table.lockedAt} IS NULL) = (${table.lockedByUserId} IS NULL)`,
    ),
    check(
      'ck_payout_batches_approval_actor',
      sql`(${table.approvedAt} IS NULL) = (${table.approvedByUserId} IS NULL)`,
    ),
    check(
      'ck_payout_batches_approved_locked',
      sql`${table.status} NOT IN ('APPROVED', 'PAID') OR (${table.approvedAt} IS NOT NULL AND ${table.lockedAt} IS NOT NULL)`,
    ),
    check(
      'ck_payout_batches_paid',
      sql`(${table.status} = 'PAID') = (${table.paidAt} IS NOT NULL)`,
    ),
    uniqueIndex('uq_payout_batches_code').on(table.batchCode),
    uniqueIndex('uq_payout_batches_live_period')
      .on(table.periodStart, table.periodEnd)
      .where(sql`${table.status} <> 'CANCELLED'`),
    index('idx_payout_batches_status').on(table.status, table.periodEnd),
    index('idx_payout_batches_created_by').on(table.createdByUserId),
    index('idx_payout_batches_approved_by')
      .on(table.approvedByUserId)
      .where(sql`${table.approvedByUserId} IS NOT NULL`),
    index('idx_payout_batches_locked_by')
      .on(table.lockedByUserId)
      .where(sql`${table.lockedByUserId} IS NOT NULL`),
  ],
);

/**
 * One vendor's line in a payout batch. Q47: the beneficiary account is copied
 * from the vendor's approved application (`sourceApplicationId`) when the
 * period is drawn up; a line without it cannot be approved. A vendor reads its
 * own lines; only admin mode writes or deletes.
 */
export const payoutItems = pgTable(
  'payout_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => payoutBatches.id, { onDelete: 'restrict' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    status: text('status').$type<PayoutItemStatus>().notNull().default('PENDING'),
    orderCount: integer('order_count').notNull().default(0),
    grossAmountMinor: bigint('gross_amount_minor', { mode: 'number' }).notNull(),
    commissionAmountMinor: bigint('commission_amount_minor', { mode: 'number' })
      .notNull()
      .default(0),
    deductionAmountMinor: bigint('deduction_amount_minor', { mode: 'number' }).notNull().default(0),
    netAmountMinor: bigint('net_amount_minor', { mode: 'number' }).notNull(),
    currencyCode: char('currency_code', { length: 3 }).notNull().default('VND'),
    sourceApplicationId: uuid('source_application_id').references(() => vendorApplications.id, {
      onDelete: 'restrict',
    }),
    beneficiaryBankCode: text('beneficiary_bank_code'),
    beneficiaryBankName: text('beneficiary_bank_name'),
    beneficiaryAccountNumber: text('beneficiary_account_number'),
    beneficiaryAccountHolder: text('beneficiary_account_holder'),
    /** "Mã lệnh chi" — the transfer order reference. */
    paymentOrderCode: text('payment_order_code'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_payout_items_status',
      sql`${table.status} IN ('PENDING', 'APPROVED', 'PAID', 'FAILED', 'ON_HOLD')`,
    ),
    check(
      'ck_payout_items_amounts',
      sql`${table.orderCount} >= 0 AND ${table.grossAmountMinor} >= 0 AND ${table.commissionAmountMinor} >= 0 AND ${table.deductionAmountMinor} >= 0 AND ${table.netAmountMinor} >= 0 AND ${table.netAmountMinor} = ${table.grossAmountMinor} - ${table.commissionAmountMinor} - ${table.deductionAmountMinor}`,
    ),
    check(
      'ck_payout_items_approval_actor',
      sql`(${table.approvedAt} IS NULL) = (${table.approvedByUserId} IS NULL)`,
    ),
    check(
      'ck_payout_items_approved',
      sql`${table.status} NOT IN ('APPROVED', 'PAID') OR (${table.approvedAt} IS NOT NULL AND ${table.beneficiaryBankCode} IS NOT NULL AND ${table.beneficiaryAccountNumber} IS NOT NULL AND ${table.beneficiaryAccountHolder} IS NOT NULL)`,
    ),
    check('ck_payout_items_paid', sql`(${table.status} = 'PAID') = (${table.paidAt} IS NOT NULL)`),
    check(
      'ck_payout_items_paid_order',
      sql`${table.status} <> 'PAID' OR ${table.paymentOrderCode} IS NOT NULL`,
    ),
    uniqueIndex('uq_payout_items_batch_vendor').on(table.batchId, table.vendorId),
    uniqueIndex('uq_payout_items_id_vendor').on(table.id, table.vendorId),
    uniqueIndex('uq_payout_items_payment_order_code')
      .on(table.paymentOrderCode)
      .where(sql`${table.paymentOrderCode} IS NOT NULL`),
    index('idx_payout_items_vendor').on(table.vendorId, table.createdAt),
    index('idx_payout_items_batch_status').on(table.batchId, table.status),
    index('idx_payout_items_source_application')
      .on(table.sourceApplicationId)
      .where(sql`${table.sourceApplicationId} IS NOT NULL`),
    index('idx_payout_items_approved_by')
      .on(table.approvedByUserId)
      .where(sql`${table.approvedByUserId} IS NOT NULL`),
  ],
);

/**
 * The statement of a payout line by sub-order. A sub-order is paid out once
 * ever (unique `subOrderId`); composite FKs keep item, sub-order and vendor in
 * agreement.
 */
export const payoutItemSubOrders = pgTable(
  'payout_item_sub_orders',
  {
    payoutItemId: uuid('payout_item_id').notNull(),
    subOrderId: uuid('sub_order_id').notNull(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    netAmountMinor: bigint('net_amount_minor', { mode: 'number' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'payout_item_sub_orders_pkey',
      columns: [table.payoutItemId, table.subOrderId],
    }),
    foreignKey({
      name: 'fk_payout_item_sub_orders_item_vendor',
      columns: [table.payoutItemId, table.vendorId],
      foreignColumns: [payoutItems.id, payoutItems.vendorId],
    }).onDelete('restrict'),
    foreignKey({
      name: 'fk_payout_item_sub_orders_sub_order_vendor',
      columns: [table.subOrderId, table.vendorId],
      foreignColumns: [subOrders.id, subOrders.vendorId],
    }).onDelete('restrict'),
    check('ck_payout_item_sub_orders_amount', sql`${table.netAmountMinor} >= 0`),
    uniqueIndex('uq_payout_item_sub_orders_sub_order').on(table.subOrderId),
    index('idx_payout_item_sub_orders_vendor').on(table.vendorId),
  ],
);

export type PayoutBatch = typeof payoutBatches.$inferSelect;
export type NewPayoutBatch = typeof payoutBatches.$inferInsert;
export type PayoutItem = typeof payoutItems.$inferSelect;
export type NewPayoutItem = typeof payoutItems.$inferInsert;
export type PayoutItemSubOrder = typeof payoutItemSubOrders.$inferSelect;
export type NewPayoutItemSubOrder = typeof payoutItemSubOrders.$inferInsert;
