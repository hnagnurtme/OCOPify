import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { mediaAssets } from './media-assets.js';
import { products } from './products.js';
import { vendors } from './vendors.js';

export const vendorCollections = pgTable(
  'vendor_collections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),

    title: text('title').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    coverAssetId: uuid('cover_asset_id').references(() => mediaAssets.id, {
      onDelete: 'restrict',
    }),

    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('ck_vendor_collections_title', sql`length(btrim(${table.title})) > 0`),
    check('ck_vendor_collections_slug', sql`length(btrim(${table.slug})) > 0`),
    check('ck_vendor_collections_sort_order', sql`${table.sortOrder} >= 0`),
    uniqueIndex('uq_vendor_collections_vendor_slug')
      .on(table.vendorId, table.slug)
      .where(sql`${table.deletedAt} IS NULL`),
    index('idx_vendor_collections_vendor_id').on(table.vendorId),
    index('idx_vendor_collections_active').on(table.vendorId, table.isActive, table.sortOrder),
  ],
);

export const vendorCollectionProducts = pgTable(
  'vendor_collection_products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => vendorCollections.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('ck_vendor_collection_products_sort_order', sql`${table.sortOrder} >= 0`),
    uniqueIndex('uq_vendor_collection_products_collection_product').on(
      table.collectionId,
      table.productId,
    ),
    index('idx_vendor_collection_products_collection_id').on(table.collectionId),
    index('idx_vendor_collection_products_product_id').on(table.productId),
  ],
);

export type VendorCollection = typeof vendorCollections.$inferSelect;
export type NewVendorCollection = typeof vendorCollections.$inferInsert;
export type VendorCollectionProduct = typeof vendorCollectionProducts.$inferSelect;
export type NewVendorCollectionProduct = typeof vendorCollectionProducts.$inferInsert;
