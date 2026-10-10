import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { browsingSessions } from './browsing-sessions.js';
import { products } from './products.js';
import { users } from './users.js';

export type ProductInteractionEventType = 'PRODUCT_CLICK' | 'PRODUCT_VIEW';

export type ProductInteractionSource =
  'HOME_RECOMMENDATIONS' | 'HOME_FLASH_SALE' | 'HOME_FEATURED' | 'PRODUCT_DETAIL';

/**
 * Append-only behaviour events. Exactly one subject owns each row: a signed-in
 * user or a verified visitor session, never both and never neither.
 *
 * There is no `updated_at`: rows are immutable (runtime UPDATE/DELETE is
 * revoked in 99-grants.sql), so `received_at` is the creation timestamp, in the
 * same spirit as `audit_logs`. Retention (90 days) is enforced by
 * `public.purge_browsing_data`.
 */
export const productInteractions = pgTable(
  'product_interactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    /** Client-generated idempotency key; unique per subject, not globally. */
    clientEventId: uuid('client_event_id').notNull(),

    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),

    // RESTRICT: a session is only purged once none of its events remain.
    browsingSessionId: uuid('browsing_session_id').references(() => browsingSessions.id, {
      onDelete: 'restrict',
    }),

    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),

    eventType: text('event_type').$type<ProductInteractionEventType>().notNull(),

    source: text('source').$type<ProductInteractionSource>().notNull(),

    /** Client clock, bounded by ck_product_interactions_occurred_at_skew. */
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),

    /** Server clock. Never taken from the request. */
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_product_interactions_subject',
      sql`(${table.userId} IS NULL) <> (${table.browsingSessionId} IS NULL)`,
    ),

    check(
      'ck_product_interactions_event_type',
      sql`${table.eventType} IN ('PRODUCT_CLICK', 'PRODUCT_VIEW')`,
    ),

    check(
      'ck_product_interactions_source',
      sql`${table.source} IN (
        'HOME_RECOMMENDATIONS', 'HOME_FLASH_SALE', 'HOME_FEATURED', 'PRODUCT_DETAIL'
      )`,
    ),

    // At most 7 days old and 5 minutes ahead, relative to the server timestamp.
    check(
      'ck_product_interactions_occurred_at_skew',
      sql`${table.occurredAt} >= ${table.receivedAt} - interval '7 days'
          AND ${table.occurredAt} <= ${table.receivedAt} + interval '5 minutes'`,
    ),

    uniqueIndex('uq_product_interactions_user_event')
      .on(table.userId, table.clientEventId)
      .where(sql`${table.userId} IS NOT NULL`),

    uniqueIndex('uq_product_interactions_session_event')
      .on(table.browsingSessionId, table.clientEventId)
      .where(sql`${table.browsingSessionId} IS NOT NULL`),

    index('idx_product_interactions_user_occurred')
      .on(table.userId, table.occurredAt.desc(), table.id.desc())
      .where(sql`${table.userId} IS NOT NULL`),

    index('idx_product_interactions_session_occurred')
      .on(table.browsingSessionId, table.occurredAt.desc(), table.id.desc())
      .where(sql`${table.browsingSessionId} IS NOT NULL`),

    index('idx_product_interactions_product_occurred').on(table.productId, table.occurredAt),

    // Retention purge scans by server time.
    index('idx_product_interactions_received_at').on(table.receivedAt),
  ],
);

export type ProductInteraction = typeof productInteractions.$inferSelect;
export type NewProductInteraction = typeof productInteractions.$inferInsert;
