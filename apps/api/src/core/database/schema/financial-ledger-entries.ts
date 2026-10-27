import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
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
import {
  type PaymentProviderCode,
  type PaymentStatementCounterparty,
  payments,
} from './payments.js';
import { subOrders } from './sub-orders.js';
import { users } from './users.js';
import { vendors } from './vendors.js';
import { webhookEvents } from './webhook-events.js';

export type FinancialLedgerEntryType =
  | 'PAYMENT_IN_ESCROW'
  | 'ESCROW_RELEASE_TO_VENDOR'
  | 'PLATFORM_COMMISSION'
  | 'VOUCHER_SUBSIDY'
  | 'SHIPPING_CLEARING'
  | 'REFUND_OUT'
  | 'PAYOUT_OUT'
  | 'COD_COLLECTED_BY_CARRIER'
  | 'CARRIER_RECONCILIATION_SETTLED'
  | 'COD_ESCROW_ALLOCATED';

export type LedgerDirection = 'CREDIT' | 'DEBIT';

export type FinancialAccountBucket =
  | 'PLATFORM_ESCROW'
  | 'VENDOR_PAYABLE'
  | 'PLATFORM_REVENUE'
  | 'PLATFORM_PROMOTION_EXPENSE'
  | 'PLATFORM_SHIPPING_CLEARING'
  | 'CUSTOMER_REFUND'
  | 'CARRIER_RECEIVABLE'
  | 'COD_CLEARING'
  | 'PLATFORM_BANK';

export const financialLedgerEntries = pgTable(
  'financial_ledger_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    sequenceNo: bigserial('sequence_no', { mode: 'number' }).notNull(),

    transactionRef: text('transaction_ref').notNull(),

    entryType: text('entry_type').$type<FinancialLedgerEntryType>().notNull(),

    direction: text('direction').$type<LedgerDirection>().notNull(),

    accountBucket: text('account_bucket').$type<FinancialAccountBucket>().notNull(),

    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),

    balanceBeforeMinor: bigint('balance_before_minor', { mode: 'number' }).notNull(),

    balanceAfterMinor: bigint('balance_after_minor', { mode: 'number' }).notNull(),

    currency: text('currency').notNull().default('VND'),

    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'restrict' }),

    subOrderId: uuid('sub_order_id').references(() => subOrders.id, {
      onDelete: 'restrict',
    }),

    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'restrict' }),

    refundId: uuid('refund_id'),

    vendorId: uuid('vendor_id').references(() => vendors.id, { onDelete: 'restrict' }),

    buyerId: uuid('buyer_id').references(() => users.id, { onDelete: 'restrict' }),

    webhookEventId: uuid('webhook_event_id').references(() => webhookEvents.id, {
      onDelete: 'restrict',
    }),

    provider: text('provider').$type<PaymentProviderCode | 'COD_BANK_PAYOUT' | 'VOUCHER'>(),

    providerTxnId: text('provider_txn_id'),

    bankReferenceCode: text('bank_reference_code'),

    counterpartySnapshot: jsonb('counterparty_snapshot').$type<PaymentStatementCounterparty>(),

    description: text('description').notNull(),

    dedupeKey: text('dedupe_key').notNull(),

    prevEntryHash: text('prev_entry_hash').notNull(),

    entryHash: text('entry_hash').notNull(),

    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_financial_ledger_entry_type',
      sql`${table.entryType} IN ('PAYMENT_IN_ESCROW', 'ESCROW_RELEASE_TO_VENDOR', 'PLATFORM_COMMISSION', 'VOUCHER_SUBSIDY', 'SHIPPING_CLEARING', 'REFUND_OUT', 'PAYOUT_OUT', 'COD_COLLECTED_BY_CARRIER', 'CARRIER_RECONCILIATION_SETTLED', 'COD_ESCROW_ALLOCATED')`,
    ),
    check('ck_financial_ledger_direction', sql`${table.direction} IN ('CREDIT', 'DEBIT')`),
    check(
      'ck_financial_ledger_bucket',
      sql`${table.accountBucket} IN ('PLATFORM_ESCROW', 'VENDOR_PAYABLE', 'PLATFORM_REVENUE', 'PLATFORM_PROMOTION_EXPENSE', 'PLATFORM_SHIPPING_CLEARING', 'CUSTOMER_REFUND', 'CARRIER_RECEIVABLE', 'COD_CLEARING', 'PLATFORM_BANK')`,
    ),
    check('ck_financial_ledger_amount_positive', sql`${table.amountMinor} > 0`),
    uniqueIndex('uq_financial_ledger_sequence_no').on(table.sequenceNo),
    uniqueIndex('uq_financial_ledger_dedupe_key').on(table.dedupeKey),
    uniqueIndex('uq_financial_ledger_entry_hash').on(table.entryHash),
    index('idx_financial_ledger_order_id').on(table.orderId),
    index('idx_financial_ledger_payment_id').on(table.paymentId),
    index('idx_financial_ledger_bucket_seq').on(table.accountBucket, table.sequenceNo),
    index('idx_financial_ledger_bank_ref').on(table.bankReferenceCode),
  ],
);

export type FinancialLedgerEntry = typeof financialLedgerEntries.$inferSelect;
export type NewFinancialLedgerEntry = typeof financialLedgerEntries.$inferInsert;
