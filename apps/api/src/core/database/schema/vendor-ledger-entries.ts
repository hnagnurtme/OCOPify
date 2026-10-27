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

import type { LedgerDirection } from './financial-ledger-entries.js';
import { orders } from './orders.js';
import { subOrders } from './sub-orders.js';
import { vendors } from './vendors.js';

export type VendorLedgerEntryType =
  'SALE' | 'COMMISSION' | 'SHIPPING_DEBT_WEIGHT' | 'SHIPPING_DEBT_RETURN' | 'REFUND' | 'PAYOUT';

export const vendorLedgerEntries = pgTable(
  'vendor_ledger_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    sequenceNo: bigserial('sequence_no', { mode: 'number' }).notNull(),

    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),

    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'restrict' }),

    subOrderId: uuid('sub_order_id').references(() => subOrders.id, { onDelete: 'restrict' }),

    refundId: uuid('refund_id'),

    entryType: text('entry_type').$type<VendorLedgerEntryType>().notNull(),

    direction: text('direction').$type<LedgerDirection>().notNull(),

    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),

    balanceBeforeMinor: bigint('balance_before_minor', { mode: 'number' }).notNull(),

    balanceAfterMinor: bigint('balance_after_minor', { mode: 'number' }).notNull(),

    dedupeKey: text('dedupe_key').notNull(),

    description: text('description').notNull(),

    metadata: jsonb('metadata').$type<Record<string, unknown>>(),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_vendor_ledger_entry_type',
      sql`${table.entryType} IN ('SALE', 'COMMISSION', 'SHIPPING_DEBT_WEIGHT', 'SHIPPING_DEBT_RETURN', 'REFUND', 'PAYOUT')`,
    ),
    check('ck_vendor_ledger_direction', sql`${table.direction} IN ('CREDIT', 'DEBIT')`),
    check('ck_vendor_ledger_amount_positive', sql`${table.amountMinor} > 0`),
    uniqueIndex('uq_vendor_ledger_sequence_no').on(table.sequenceNo),
    uniqueIndex('uq_vendor_ledger_dedupe_key').on(table.dedupeKey),
    index('idx_vendor_ledger_vendor_seq').on(table.vendorId, table.sequenceNo),
    index('idx_vendor_ledger_sub_order_id').on(table.subOrderId),
  ],
);

export type VendorLedgerEntry = typeof vendorLedgerEntries.$inferSelect;
export type NewVendorLedgerEntry = typeof vendorLedgerEntries.$inferInsert;
