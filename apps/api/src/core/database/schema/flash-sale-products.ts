import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  check,
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { flashSales } from './flash-sales.js';
import { productVariants } from './product-variants.js';

export const flashSaleProducts = pgTable(
  'flash_sale_products',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    flashSaleId: uuid('flash_sale_id')
      .notNull()
      .references(() => flashSales.id, { onDelete: 'restrict' }),

    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),

    priceMinor: bigint('price_minor', { mode: 'bigint' }).notNull(),

    currencyCode: char('currency_code', { length: 3 }).notNull().default('VND'),

    sortOrder: integer('sort_order').notNull().default(0),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'ck_flash_sale_products_price',
      sql`${table.priceMinor} > 0
          AND ${table.priceMinor} <= 9007199254740991`,
    ),

    check('ck_flash_sale_products_currency', sql`${table.currencyCode} = 'VND'`),

    check('ck_flash_sale_products_sort_order', sql`${table.sortOrder} >= 0`),

    uniqueIndex('uq_flash_sale_products_live_variant')
      .on(table.flashSaleId, table.variantId)
      .where(sql`${table.deletedAt} IS NULL`),

    index('idx_flash_sale_products_campaign_sort').on(table.flashSaleId, table.sortOrder, table.id),

    index('idx_flash_sale_products_variant_id').on(table.variantId),
  ],
);

export type FlashSaleProduct = typeof flashSaleProducts.$inferSelect;
export type NewFlashSaleProduct = typeof flashSaleProducts.$inferInsert;
