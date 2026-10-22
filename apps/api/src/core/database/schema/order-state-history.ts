import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { orders } from './orders.js';
import { subOrders } from './sub-orders.js';
import { users } from './users.js';
import { vendors } from './vendors.js';

export type OrderHistoryEntityType = 'MASTER_ORDER' | 'SUB_ORDER' | 'PAYMENT' | 'ESCROW';

export type OrderHistoryActorType = 'BUYER' | 'VENDOR' | 'ADMIN' | 'SYSTEM_WEBHOOK' | 'SYSTEM_CRON';

export const orderStateHistory = pgTable(
  'order_state_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),

    subOrderId: uuid('sub_order_id').references(() => subOrders.id, { onDelete: 'cascade' }),

    vendorId: uuid('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),

    buyerId: uuid('buyer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    entityType: text('entity_type').$type<OrderHistoryEntityType>().notNull(),

    fromStatus: text('from_status'),

    toStatus: text('to_status').notNull(),

    actorType: text('actor_type').$type<OrderHistoryActorType>().notNull(),

    actorId: uuid('actor_id'),

    ipAddress: text('ip_address'),

    userAgent: text('user_agent'),

    reason: text('reason'),

    metadata: jsonb('metadata').$type<Record<string, unknown>>(),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_order_state_history_entity_type',
      sql`${table.entityType} IN ('MASTER_ORDER', 'SUB_ORDER', 'PAYMENT', 'ESCROW')`,
    ),
    check(
      'ck_order_state_history_actor_type',
      sql`${table.actorType} IN ('BUYER', 'VENDOR', 'ADMIN', 'SYSTEM_WEBHOOK', 'SYSTEM_CRON')`,
    ),
    index('idx_order_state_history_order_id').on(table.orderId, table.createdAt),
    index('idx_order_state_history_sub_order_id').on(table.subOrderId, table.createdAt),
  ],
);

export type OrderStateHistory = typeof orderStateHistory.$inferSelect;
export type NewOrderStateHistory = typeof orderStateHistory.$inferInsert;
