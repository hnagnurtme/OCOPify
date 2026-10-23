import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { orders } from './orders.js';
import { type PaymentProviderCode, payments } from './payments.js';
import { platformVouchers } from './platform-vouchers.js';
import { subOrders } from './sub-orders.js';
import { users } from './users.js';
import { vendors } from './vendors.js';

export type RefundReasonCode =
  | 'USER_CANCEL'
  | 'VENDOR_REJECT'
  | 'SLA_TIMEOUT'
  | 'LATE_IPN_NO_STOCK'
  | 'DISPUTE_WON'
  | 'PERISHABLE_DAMAGED'
  | 'GOODS_RETURNED'
  | 'QUALITY_DISPUTE';

export type RefundStatus = 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';

export type RefundDestinationType = 'ORIGINAL_PAYMENT' | 'BANK_ACCOUNT' | 'PLATFORM_VOUCHER';

export interface RefundBankDestinationSnapshot {
  bankCode: string;
  bankName: string;
  accountNumberMasked: string;
  accountHolderName: string;
}

export const refunds = pgTable(
  'refunds',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    refundCode: text('refund_code').notNull(),

    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),

    subOrderId: uuid('sub_order_id').references(() => subOrders.id, { onDelete: 'restrict' }),

    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'restrict' }),

    buyerId: uuid('buyer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    vendorId: uuid('vendor_id').references(() => vendors.id, { onDelete: 'restrict' }),

    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),

    reason: text('reason').$type<RefundReasonCode>().notNull(),

    status: text('status').$type<RefundStatus>().notNull().default('PENDING'),

    isReturnRequired: boolean('is_return_required').notNull().default(false),

    refundDestinationType: text('refund_destination_type')
      .$type<RefundDestinationType>()
      .notNull()
      .default('ORIGINAL_PAYMENT'),

    voucherId: uuid('voucher_id').references(() => platformVouchers.id, { onDelete: 'set null' }),

    provider: text('provider').$type<PaymentProviderCode | 'COD_BANK_PAYOUT' | 'VOUCHER'>(),

    providerRefundId: text('provider_refund_id'),

    refundBankSnapshot: jsonb('refund_bank_snapshot').$type<RefundBankDestinationSnapshot>(),

    notes: text('notes'),

    processedAt: timestamp('processed_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_refunds_reason',
      sql`${table.reason} IN ('USER_CANCEL', 'VENDOR_REJECT', 'SLA_TIMEOUT', 'LATE_IPN_NO_STOCK', 'DISPUTE_WON', 'PERISHABLE_DAMAGED', 'GOODS_RETURNED', 'QUALITY_DISPUTE')`,
    ),
    check(
      'ck_refunds_status',
      sql`${table.status} IN ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED')`,
    ),
    check(
      'ck_refunds_destination_type',
      sql`${table.refundDestinationType} IN ('ORIGINAL_PAYMENT', 'BANK_ACCOUNT', 'PLATFORM_VOUCHER')`,
    ),
    check('ck_refunds_amount_positive', sql`${table.amountMinor} > 0`),
    uniqueIndex('uq_refunds_refund_code').on(table.refundCode),
    index('idx_refunds_order_id').on(table.orderId),
    index('idx_refunds_buyer_id').on(table.buyerId),
    index('idx_refunds_vendor_id').on(table.vendorId),
  ],
);

export type Refund = typeof refunds.$inferSelect;
export type NewRefund = typeof refunds.$inferInsert;
