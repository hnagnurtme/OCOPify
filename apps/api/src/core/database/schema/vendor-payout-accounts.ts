import { sql } from 'drizzle-orm';
import {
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
import { vendorApplications } from './vendor-applications.js';
import { vendors } from './vendors.js';

export type VendorPayoutAccountStatus =
  'PENDING_OTP' | 'ACTIVE' | 'SUPERSEDED' | 'CANCELLED' | 'EXPIRED';

/**
 * One version of the bank account a shop is paid into (DR-0053).
 *
 * The `ACTIVE` row is the single source of the payout beneficiary: payout
 * batches and the tax report read it, and the application review inserts one
 * when a shop is approved. A change request is a `PENDING_OTP` row that only
 * becomes `ACTIVE` after the owner types the emailed code. At most one
 * `ACTIVE` and one `PENDING_OTP` row exist per shop.
 *
 * `vendor_applications.bank_*` stays untouched: it is the evidence of what the
 * applicant submitted on the day.
 */
export const vendorPayoutAccounts = pgTable(
  'vendor_payout_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),

    bankCode: text('bank_code').notNull(),

    /** The bank's name as it read when the account was nominated. */
    bankName: text('bank_name').notNull(),

    /** Whitespace stripped. Stored as plain text; column encryption is a separate decision. */
    accountNumber: text('account_number').notNull(),

    /** Upper case, no diacritics. */
    accountHolder: text('account_holder').notNull(),

    status: text('status').$type<VendorPayoutAccountStatus>().notNull(),

    sourceApplicationId: uuid('source_application_id').references(() => vendorApplications.id, {
      onDelete: 'restrict',
    }),

    requestedByUserId: uuid('requested_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),

    expiresAt: timestamp('expires_at', { withTimezone: true }),

    otpSendCount: integer('otp_send_count').notNull().default(0),

    activatedAt: timestamp('activated_at', { withTimezone: true }),
    supersededAt: timestamp('superseded_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_vendor_payout_accounts_status',
      sql`${table.status} IN ('PENDING_OTP', 'ACTIVE', 'SUPERSEDED', 'CANCELLED', 'EXPIRED')`,
    ),
    check(
      'ck_vendor_payout_accounts_account_number',
      sql`${table.accountNumber} ~ '^[0-9]{6,19}$'`,
    ),
    check(
      'ck_vendor_payout_accounts_holder',
      sql`length(btrim(${table.accountHolder})) BETWEEN 2 AND 100`,
    ),
    check('ck_vendor_payout_accounts_send_count', sql`${table.otpSendCount} >= 0`),
    check(
      'ck_vendor_payout_accounts_pending_expiry',
      sql`${table.status} <> 'PENDING_OTP' OR ${table.expiresAt} IS NOT NULL`,
    ),
    check(
      'ck_vendor_payout_accounts_lifecycle',
      sql`(${table.status} NOT IN ('ACTIVE', 'SUPERSEDED') OR ${table.activatedAt} IS NOT NULL)
        AND ((${table.status} = 'SUPERSEDED') = (${table.supersededAt} IS NOT NULL))
        AND ((${table.status} = 'CANCELLED') = (${table.cancelledAt} IS NOT NULL))`,
    ),
    uniqueIndex('uq_vendor_payout_accounts_active')
      .on(table.vendorId)
      .where(sql`${table.status} = 'ACTIVE'`),
    uniqueIndex('uq_vendor_payout_accounts_pending')
      .on(table.vendorId)
      .where(sql`${table.status} = 'PENDING_OTP'`),
    index('idx_vendor_payout_accounts_vendor_created').on(table.vendorId, table.createdAt),
    index('idx_vendor_payout_accounts_bank').on(table.bankCode),
    index('idx_vendor_payout_accounts_source_application')
      .on(table.sourceApplicationId)
      .where(sql`${table.sourceApplicationId} IS NOT NULL`),
    index('idx_vendor_payout_accounts_requested_by')
      .on(table.requestedByUserId)
      .where(sql`${table.requestedByUserId} IS NOT NULL`),
  ],
);

export type VendorPayoutAccount = typeof vendorPayoutAccounts.$inferSelect;
export type NewVendorPayoutAccount = typeof vendorPayoutAccounts.$inferInsert;
