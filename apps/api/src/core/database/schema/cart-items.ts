import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { carts } from './carts.js';
import { productVariants } from './product-variants.js';
import { products } from './products.js';
import { vendors } from './vendors.js';

export const cartItems = pgTable(
  'cart_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),

    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),

    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),

    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),

    quantity: integer('quantity').notNull().default(1),

    isSelected: boolean('is_selected').notNull().default(true),

    unitPriceSnapshotMinor: bigint('unit_price_snapshot_minor', { mode: 'bigint' }).notNull(),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_cart_items_quantity', sql`${table.quantity} >= 1 AND ${table.quantity} <= 999`),
    check('ck_cart_items_price_snapshot', sql`${table.unitPriceSnapshotMinor} >= 0`),

    uniqueIndex('uq_cart_items_cart_variant').on(table.cartId, table.variantId),

    index('idx_cart_items_cart_id').on(table.cartId),
    index('idx_cart_items_cart_vendor').on(table.cartId, table.vendorId),
    index('idx_cart_items_variant_id').on(table.variantId),
  ],
);

export type CartItem = typeof cartItems.$inferSelect;
export type NewCartItem = typeof cartItems.$inferInsert;
