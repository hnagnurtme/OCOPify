import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * A bank an applicant can nominate for payouts.
 *
 * Reference data rather than a frontend constant: the list changes by merger
 * and by rename, and a bank that stops accepting transfers has to be
 * switchable off without a web deploy. `vendor_applications.bank_code` points
 * here, while `bank_name` keeps the name as it read on the day the application
 * was submitted — see `docs/ai/decisions/0003-danh-muc-ngan-hang-nhan-tien.md`.
 */
export const banks = pgTable(
  'banks',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    /** The short institution code, e.g. `VCB`. Stable, so the seed upserts by it. */
    code: text('code').notNull().unique('uq_banks_code'),

    /** The full legal name, which is what a payout form has to print. */
    name: text('name').notNull(),

    /** The trading name, e.g. `Vietcombank`, for a narrow column or a chip. */
    shortName: text('short_name').notNull(),

    sortOrder: integer('sort_order').notNull().default(0),

    isActive: boolean('is_active').notNull().default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_banks_code', sql`length(btrim(${table.code})) > 0`),

    check('ck_banks_name', sql`length(btrim(${table.name})) > 0`),

    check('ck_banks_short_name', sql`length(btrim(${table.shortName})) > 0`),

    check('ck_banks_sort_order', sql`${table.sortOrder} >= 0`),

    index('idx_banks_public_order')
      .on(table.sortOrder, table.id)
      .where(sql`${table.isActive} = true`),
  ],
);

export type Bank = typeof banks.$inferSelect;
export type NewBank = typeof banks.$inferInsert;
