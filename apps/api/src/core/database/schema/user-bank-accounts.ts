import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from './users.js';

export const userBankAccounts = pgTable(
  'user_bank_accounts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bankCode: text('bank_code').notNull(),
    bankName: text('bank_name').notNull(),
    accountNumberMasked: text('account_number_masked').notNull(),
    last4: text('last4').notNull(),
    accountHolderName: text('account_holder_name').notNull(),
    branchName: text('branch_name'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('ck_user_bank_accounts_bank_code', sql`length(btrim(${table.bankCode})) > 0`),
    check('ck_user_bank_accounts_bank_name', sql`length(btrim(${table.bankName})) > 0`),
    check(
      'ck_user_bank_accounts_account_holder_name',
      sql`length(btrim(${table.accountHolderName})) > 0`,
    ),
    index('idx_user_bank_accounts_user_id').on(table.userId),
  ],
);

export type UserBankAccount = typeof userBankAccounts.$inferSelect;
export type NewUserBankAccount = typeof userBankAccounts.$inferInsert;
