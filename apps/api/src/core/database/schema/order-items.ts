import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { orders } from './orders.js';
import { productVariants } from './product-variants.js';
import { products } from './products.js';
import { subOrders } from './sub-orders.js';
import { users } from './users.js';
import { vendors } from './vendors.js';

export const orderItems = pgTable(
  'order_items',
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

    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),

    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),

    productNameSnapshot: text('product_name_snapshot').notNull(),

    productSlugSnapshot: text('product_slug_snapshot').notNull(),
    variantNameSnapshot: text('variant_name_snapshot').notNull(),
    skuSnapshot: text('sku_snapshot').notNull(),
    unitLabelSnapshot: text('unit_label_snapshot').notNull(),
    thumbnailUrlSnapshot: text('thumbnail_url_snapshot'),
    ocopStarRatingSnapshot: integer('ocop_star_rating_snapshot'),
    ocopCertificateNoSnapshot: text('ocop_certificate_no_snapshot'),
    weightGramsSnapshot: integer('weight_grams_snapshot').notNull().default(500),

    unitPriceMinor: bigint('unit_price_minor', { mode: 'number' }).notNull(),

    originalUnitPriceMinor: bigint('original_unit_price_minor', { mode: 'number' }).notNull(),

    isFlashSaleApplied: boolean('is_flash_sale_applied').notNull().default(false),

    quantity: integer('quantity').notNull(),

    lineTotalMinor: bigint('line_total_minor', { mode: 'number' }).notNull(),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_order_items_quantity_positive', sql`${table.quantity} > 0`),
    check(
      'ck_order_items_prices_non_negative',
      sql`${table.unitPriceMinor} >= 0 AND ${table.originalUnitPriceMinor} >= 0 AND ${table.lineTotalMinor} >= 0`,
    ),
    index('idx_order_items_order_id').on(table.orderId),
    index('idx_order_items_sub_order_id').on(table.subOrderId),
    index('idx_order_items_vendor_id').on(table.vendorId),
    index('idx_order_items_buyer_id').on(table.buyerId),
    // Read by `catalog_product_sold_count` (0055).
    index('idx_order_items_product_id').on(table.productId),
  ],
);

export type OrderItem = typeof orderItems.$inferSelect;
export type NewOrderItem = typeof orderItems.$inferInsert;
