import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { products } from './products.js';

export interface VariantCustomAttribute {
  key: string;
  label: string;
  value: string;
  unit?: string;
}

export interface VariantShippingMetadata {
  weightGrams?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  isFragile?: boolean;
}

export interface ProductVariantAttributes {
  unitLabel?: string;
  customAttributes?: VariantCustomAttribute[];
  shipping?: VariantShippingMetadata;
}

export const productVariants = pgTable(
  'product_variants',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    productId: uuid('product_id').notNull(),

    vendorId: uuid('vendor_id').notNull(),

    sku: text('sku').notNull(),

    name: text('name').notNull(),

    attributes: jsonb('attributes').$type<ProductVariantAttributes>().notNull().default({}),

    priceMinor: bigint('price_minor', { mode: 'bigint' }).notNull(),

    stockQuantity: integer('stock_quantity').notNull().default(0),

    currencyCode: char('currency_code', { length: 3 }).notNull().default('VND'),

    isDefault: boolean('is_default').notNull().default(false),

    isActive: boolean('is_active').notNull().default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'fk_product_variants_product_vendor',
      columns: [table.productId, table.vendorId],
      foreignColumns: [products.id, products.vendorId],
    }).onDelete('restrict'),

    unique('uq_product_variants_vendor_sku').on(table.vendorId, table.sku),

    check('ck_product_variants_sku', sql`length(btrim(${table.sku})) > 0`),

    check('ck_product_variants_name', sql`length(btrim(${table.name})) > 0`),

    check(
      'ck_product_variants_price_minor',
      sql`${table.priceMinor} >= 0
          AND ${table.priceMinor} <= 9007199254740991`,
    ),

    check('ck_product_variants_stock_quantity', sql`${table.stockQuantity} >= 0`),

    check('ck_product_variants_currency_code', sql`${table.currencyCode} = 'VND'`),

    check('ck_product_variants_default_active', sql`NOT ${table.isDefault} OR ${table.isActive}`),

    check(
      'ck_product_variants_deleted_inactive',
      sql`${table.deletedAt} IS NULL
          OR (NOT ${table.isActive} AND NOT ${table.isDefault})`,
    ),

    index('idx_product_variants_product_vendor').on(table.productId, table.vendorId),

    uniqueIndex('uq_product_variants_active_default').on(table.productId).where(sql`
        ${table.isDefault} = true
        AND ${table.isActive} = true
        AND ${table.deletedAt} IS NULL
      `),
  ],
);

export type ProductVariant = typeof productVariants.$inferSelect;
export type NewProductVariant = typeof productVariants.$inferInsert;
