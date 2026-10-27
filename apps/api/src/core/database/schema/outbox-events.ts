import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export type OutboxEventType =
  | 'ORDER_PLACED_BUYER_EMAIL'
  | 'ORDER_PAID_BUYER_RECEIPT_EMAIL'
  | 'SUB_ORDER_NEW_VENDOR_EMAIL'
  | 'ORDER_CANCELLED_BUYER_EMAIL'
  | 'CANCEL_GATEWAY_PAYMENT_INTENT';

export type OutboxEventStatus = 'PENDING' | 'PROCESSING' | 'PROCESSED' | 'FAILED';

export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    eventType: text('event_type').$type<OutboxEventType>().notNull(),

    aggregateType: text('aggregate_type').notNull(),

    aggregateId: uuid('aggregate_id').notNull(),

    dedupeKey: text('dedupe_key').notNull(),

    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),

    status: text('status').$type<OutboxEventStatus>().notNull().default('PENDING'),

    attempts: integer('attempts').notNull().default(0),

    maxAttempts: integer('max_attempts').notNull().default(5),

    nextRetryAt: timestamp('next_retry_at', { withTimezone: true }).notNull().defaultNow(),

    lastError: text('last_error'),

    processedAt: timestamp('processed_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_outbox_events_status',
      sql`${table.status} IN ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED')`,
    ),
    check(
      'ck_outbox_events_attempts_non_negative',
      sql`${table.attempts} >= 0 AND ${table.maxAttempts} > 0`,
    ),
    uniqueIndex('uq_outbox_events_dedupe_key').on(table.dedupeKey),
    index('idx_outbox_events_pending_retry').on(table.status, table.nextRetryAt),
    index('idx_outbox_events_aggregate').on(table.aggregateType, table.aggregateId),
  ],
);

export type OutboxEvent = typeof outboxEvents.$inferSelect;
export type NewOutboxEvent = typeof outboxEvents.$inferInsert;
