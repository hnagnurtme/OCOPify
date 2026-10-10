import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const browsingSessions = pgTable(
  'browsing_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenHash: text('token_hash').notNull().unique('uq_browsing_sessions_token_hash'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_browsing_sessions_token_hash', sql`${table.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check(
      'ck_browsing_sessions_expiry_after_created',
      sql`${table.expiresAt} > ${table.createdAt}`,
    ),
    // Absolute 30-day lifetime; a session can never be extended past it.
    check(
      'ck_browsing_sessions_ttl_max',
      sql`${table.expiresAt} <= ${table.createdAt} + interval '30 days'`,
    ),
    check(
      'ck_browsing_sessions_revoked_after_created',
      sql`${table.revokedAt} IS NULL OR ${table.revokedAt} >= ${table.createdAt}`,
    ),
    index('idx_browsing_sessions_expires_at').on(table.expiresAt),
    index('idx_browsing_sessions_revoked_at')
      .on(table.revokedAt)
      .where(sql`${table.revokedAt} IS NOT NULL`),
  ],
);

export type BrowsingSession = typeof browsingSessions.$inferSelect;
export type NewBrowsingSession = typeof browsingSessions.$inferInsert;
