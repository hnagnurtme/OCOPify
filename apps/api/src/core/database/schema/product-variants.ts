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

    /*
     * Packaging spec, per variant rather than per product: a jar of 250g and a
     * jar of 500g are two variants with two weights and two boxes. US-2.1 makes
     * weight and the three dimensions acceptance criteria, and the courier
     * needs them to compute volumetric weight (DR-0012).
     *
     * All seven are nullable: the rows that existed before this column did
     * cannot be filled in retroactively, and a `DRAFT` is allowed to be
     * incomplete. The platform's publication check is where completeness is
     * enforced, not the table.
     */
    netWeightGrams: integer('net_weight_grams'),

    grossWeightGrams: integer('gross_weight_grams'),

    lengthCm: integer('length_cm'),

    widthCm: integer('width_cm'),

    heightCm: integer('height_cm'),

    shelfLifeDays: integer('shelf_life_days'),

    packagingSpec: text('packaging_spec'),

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

    check(
      'ck_product_variants_net_weight_grams',
      sql`${table.netWeightGrams} IS NULL OR ${table.netWeightGrams} > 0`,
    ),

    check(
      'ck_product_variants_gross_weight_grams',
      sql`${table.grossWeightGrams} IS NULL OR ${table.grossWeightGrams} > 0`,
    ),

    // Gross includes the packaging, so it can never be the lighter of the two.
    check(
      'ck_product_variants_weight_order',
      sql`${table.netWeightGrams} IS NULL
          OR ${table.grossWeightGrams} IS NULL
          OR ${table.grossWeightGrams} >= ${table.netWeightGrams}`,
    ),

    check('ck_product_variants_length_cm', sql`${table.lengthCm} IS NULL OR ${table.lengthCm} > 0`),

    check('ck_product_variants_width_cm', sql`${table.widthCm} IS NULL OR ${table.widthCm} > 0`),

    check('ck_product_variants_height_cm', sql`${table.heightCm} IS NULL OR ${table.heightCm} > 0`),

    check(
      'ck_product_variants_shelf_life_days',
      sql`${table.shelfLifeDays} IS NULL OR ${table.shelfLifeDays} > 0`,
    ),

    check(
      'ck_product_variants_packaging_spec',
      sql`${table.packagingSpec} IS NULL OR length(btrim(${table.packagingSpec})) > 0`,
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
