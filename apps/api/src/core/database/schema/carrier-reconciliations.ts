import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export type ReconciliationStatus = 'DRAFT' | 'MATCHED' | 'DISCREPANCY' | 'SETTLED';

export const carrierReconciliations = pgTable(
  'carrier_reconciliations',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    reconciliationCode: text('reconciliation_code').notNull(),

    carrierCode: text('carrier_code').notNull(),

    totalShipmentsCount: integer('total_shipments_count').notNull().default(0),

    totalCodCollectedMinor: bigint('total_cod_collected_minor', { mode: 'number' })
      .notNull()
      .default(0),

    totalShippingFeeDeductedMinor: bigint('total_shipping_fee_deducted_minor', { mode: 'number' })
      .notNull()
      .default(0),

    netExpectedPayoutMinor: bigint('net_expected_payout_minor', { mode: 'number' })
      .notNull()
      .default(0),

    actualReceivedAmountMinor: bigint('actual_received_amount_minor', { mode: 'number' })
      .notNull()
      .default(0),

    discrepancyAmountMinor: bigint('discrepancy_amount_minor', { mode: 'number' })
      .notNull()
      .default(0),

    status: text('status').$type<ReconciliationStatus>().notNull().default('DRAFT'),

    bankTransferReference: text('bank_transfer_reference'),

    settledAt: timestamp('settled_at', { withTimezone: true }),

    notes: text('notes'),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_carrier_reconciliations_status',
      sql`${table.status} IN ('DRAFT', 'MATCHED', 'DISCREPANCY', 'SETTLED')`,
    ),
    check('ck_carrier_reconciliations_code', sql`length(btrim(${table.reconciliationCode})) > 0`),
    uniqueIndex('uq_carrier_reconciliations_code').on(table.reconciliationCode),
    index('idx_carrier_reconciliations_carrier_status').on(table.carrierCode, table.status),
    index('idx_carrier_reconciliations_settled_at').on(table.settledAt),
  ],
);

export type CarrierReconciliation = typeof carrierReconciliations.$inferSelect;
export type NewCarrierReconciliation = typeof carrierReconciliations.$inferInsert;
