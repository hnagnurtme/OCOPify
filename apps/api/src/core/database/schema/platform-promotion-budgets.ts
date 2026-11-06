import { sql } from 'drizzle-orm';
import { bigint, check, date, index, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core';

import { users } from './users.js';

/**
 * The platform-wide promotion budget for one month (plan/09 Q35). Reaching it
 * only warns; no voucher is stopped. `month` is the first day of the month as a
 * `YYYY-MM-01` string, and `ck_platform_promotion_budgets_month_start` keeps
 * every row on that boundary.
 */
export const platformPromotionBudgets = pgTable(
  'platform_promotion_budgets',
  {
    month: date('month', { mode: 'string' }).primaryKey(),

    amountMinor: bigint('amount_minor', { mode: 'number' }).notNull(),

    updatedByUserId: uuid('updated_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_platform_promotion_budgets_month_start',
      sql`${table.month} = date_trunc('month', ${table.month})::date`,
    ),
    check('ck_platform_promotion_budgets_amount_non_negative', sql`${table.amountMinor} >= 0`),
    index('idx_platform_promotion_budgets_updated_by').on(table.updatedByUserId),
  ],
);

export type PlatformPromotionBudget = typeof platformPromotionBudgets.$inferSelect;
export type NewPlatformPromotionBudget = typeof platformPromotionBudgets.$inferInsert;
