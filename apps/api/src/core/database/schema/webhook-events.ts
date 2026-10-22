import { sql } from 'drizzle-orm';
import {
  boolean,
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
import { type PaymentProviderCode, payments } from './payments.js';

export type WebhookProcessStatus = 'RECEIVED' | 'PROCESSED' | 'FAILED' | 'IGNORED';

export const webhookEvents = pgTable(
  'webhook_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    source: text('source').$type<PaymentProviderCode>().notNull(),

    externalEventId: text('external_event_id').notNull(),

    eventType: text('event_type').notNull(),

    signatureValid: boolean('signature_valid').notNull().default(false),

    signatureRaw: text('signature_raw'),

    payloadSha256: text('payload_sha256').notNull(),

    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),

    status: text('status').$type<WebhookProcessStatus>().notNull().default('RECEIVED'),

    orderId: uuid('order_id').references(() => orders.id, { onDelete: 'set null' }),

    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),

    errorMessage: text('error_message'),

    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'ck_webhook_events_source',
      sql`${table.source} IN ('PAYOS', 'VNPAY', 'MOMO', 'ZALOPAY')`,
    ),
    check(
      'ck_webhook_events_status',
      sql`${table.status} IN ('RECEIVED', 'PROCESSED', 'FAILED', 'IGNORED')`,
    ),
    uniqueIndex('uq_webhook_events_source_external_id').on(table.source, table.externalEventId),
    index('idx_webhook_events_order_id').on(table.orderId),
    index('idx_webhook_events_payment_id').on(table.paymentId),
  ],
);

export type WebhookEvent = typeof webhookEvents.$inferSelect;
export type NewWebhookEvent = typeof webhookEvents.$inferInsert;
