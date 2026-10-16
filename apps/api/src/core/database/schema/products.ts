import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { categories } from './categories.js';
import { provinces } from './provinces.js';
import { vendors } from './vendors.js';

/**
 * `PENDING_REVIEW` sits between the two states a vendor can reach on its own:
 * the vendor fills in a `DRAFT` and submits it, and only the platform moves it
 * to `PUBLISHED` (Functional Spec 2.1, DR-0012). A vendor-mode transaction is
 * held to that single transition by `trg_products_vendor_status_guard`.
 */
export type ProductStatus = 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'ARCHIVED';

export interface ProductSpecificationItem {
  key: string;
  label: string;
  value: string;
  unit?: string;
}

export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),

    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),

    originProvinceId: uuid('origin_province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),

    name: text('name').notNull(),

    slug: text('slug').notNull().unique('uq_products_slug'),

    summary: text('summary'),

    description: text('description'),

    specifications: jsonb('specifications')
      .$type<ProductSpecificationItem[]>()
      .notNull()
      .default([]),

    status: text('status').$type<ProductStatus>().notNull().default('DRAFT'),

    publishedAt: timestamp('published_at', { withTimezone: true }),

    isFeatured: boolean('is_featured').notNull().default(false),

    featuredSortOrder: integer('featured_sort_order').notNull().default(0),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    // Referenced by composite foreign keys on vendor-owned child records.
    unique('uq_products_id_vendor_id').on(table.id, table.vendorId),

    check(
      'ck_products_status',
      sql`${table.status} IN ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'ARCHIVED')`,
    ),

    check('ck_products_name', sql`length(btrim(${table.name})) > 0`),

    check('ck_products_slug', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),

    check('ck_products_featured_sort_order', sql`${table.featuredSortOrder} >= 0`),

    check(
      'ck_products_published_at',
      sql`${table.status} <> 'PUBLISHED' OR ${table.publishedAt} IS NOT NULL`,
    ),

    check(
      'ck_products_deleted_status',
      sql`${table.deletedAt} IS NULL OR ${table.status} = 'ARCHIVED'`,
    ),

    index('idx_products_vendor_created').on(table.vendorId, table.createdAt, table.id),

    index('idx_products_category_id').on(table.categoryId),

    index('idx_products_origin_province_id').on(table.originProvinceId),

    index('idx_products_featured').on(table.featuredSortOrder, table.id).where(sql`
        ${table.status} = 'PUBLISHED'
        AND ${table.isFeatured} = true
        AND ${table.deletedAt} IS NULL
      `),
  ],
);

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
