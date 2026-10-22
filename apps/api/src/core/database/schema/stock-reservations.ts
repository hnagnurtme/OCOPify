import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { orders } from './orders.js';
import { productVariants } from './product-variants.js';
import { subOrders } from './sub-orders.js';
import { users } from './users.js';
import { vendors } from './vendors.js';

export type StockReservationStatus = 'ACTIVE' | 'CONSUMED' | 'RELEASED';

export const stockReservations = pgTable(
  'stock_reservations',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),

    subOrderId: uuid('sub_order_id')
      .notNull()
      .references(() => subOrders.id, { onDelete: 'cascade' }),

    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),

    buyerId: uuid('buyer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),

    quantity: integer('quantity').notNull(),

    status: text('status').$type<StockReservationStatus>().notNull().default('ACTIVE'),

    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    releasedAt: timestamp('released_at', { withTimezone: true }),
    releaseReason: text('release_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_stock_reservations_quantity_positive', sql`${table.quantity} > 0`),
    check(
      'ck_stock_reservations_status',
      sql`${table.status} IN ('ACTIVE', 'CONSUMED', 'RELEASED')`,
    ),
    index('idx_stock_reservations_order_id').on(table.orderId),
    index('idx_stock_reservations_status_expires').on(table.status, table.expiresAt),
    index('idx_stock_reservations_variant_id').on(table.variantId),
  ],
);

export type StockReservation = typeof stockReservations.$inferSelect;
export type NewStockReservation = typeof stockReservations.$inferInsert;
