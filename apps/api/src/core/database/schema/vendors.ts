import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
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

import { type VendorOperationalStatus, type EntityType } from '@repo/shared-types';

import { mediaAssets } from './media-assets.js';
import { provinces } from './provinces.js';

/**
 * A selling organisation. This is the root of every isolation decision: the
 * value of `app.vendor_id` in an RLS policy is one of these ids.
 */
export const vendors = pgTable(
  'vendors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    displayName: text('display_name'),
    slug: text('slug').notNull().unique('uq_vendors_slug'),
    entityType: text('entity_type').$type<EntityType>(),
    taxId: text('tax_id'),
    hotline: text('hotline'),
    legalRepresentativeName: text('legal_representative_name'),
    addressProvince: text('address_province'),
    addressDistrict: text('address_district'),
    addressWard: text('address_ward'),
    addressDetail: text('address_detail'),
    operationalStatus: text('operational_status')
      .$type<VendorOperationalStatus>()
      .notNull()
      .default('ONBOARDING'),

    description: text('description'),

    followerCount: integer('follower_count').notNull().default(0),
    chatResponseRate: integer('chat_response_rate').notNull().default(0),
    farmerCount: integer('farmer_count').notNull().default(0),
    totalSoldCount: integer('total_sold_count').notNull().default(0),

    logoAssetId: uuid('logo_asset_id').references((): AnyPgColumn => mediaAssets.id, {
      onDelete: 'restrict',
    }),

    coverAssetId: uuid('cover_asset_id').references((): AnyPgColumn => mediaAssets.id, {
      onDelete: 'restrict',
    }),

    provinceId: uuid('province_id').references(() => provinces.id, { onDelete: 'restrict' }),

    isFeatured: boolean('is_featured').notNull().default(false),

    featuredSortOrder: integer('featured_sort_order').notNull().default(0),

    isActive: boolean('is_active').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    // The storefront branch of vendors_access_policy filters on is_active, and
    // a policy predicate runs on every single query against the table.
    check(
      'ck_vendors_operational_status',
      sql`${table.operationalStatus} IN ('ONBOARDING', 'READY_FOR_SALE', 'OFFLINE')`,
    ),

    check('ck_vendors_follower_count', sql`${table.followerCount} >= 0`),
    check(
      'ck_vendors_chat_response_rate',
      sql`${table.chatResponseRate} >= 0 AND ${table.chatResponseRate} <= 100`,
    ),
    check('ck_vendors_farmer_count', sql`${table.farmerCount} >= 0`),
    check('ck_vendors_total_sold_count', sql`${table.totalSoldCount} >= 0`),

    index('idx_vendors_is_active').on(table.isActive),
    index('idx_vendors_tax_id').on(table.taxId),
    uniqueIndex('uq_vendors_tax_id')
      .on(table.taxId)
      .where(sql`${table.taxId} IS NOT NULL`),
    index('idx_vendors_deleted_at')
      .on(table.deletedAt)
      .where(sql`deleted_at IS NULL`),

    check('ck_vendors_featured_sort_order', sql`${table.featuredSortOrder} >= 0`),

    index('idx_vendors_logo_asset_id').on(table.logoAssetId),

    index('idx_vendors_cover_asset_id').on(table.coverAssetId),

    index('idx_vendors_province_id').on(table.provinceId),

    index('idx_vendors_featured').on(table.featuredSortOrder, table.id).where(sql`
    ${table.isFeatured} = true
    AND ${table.isActive} = true
    AND ${table.operationalStatus} = 'READY_FOR_SALE'
    AND ${table.deletedAt} IS NULL
  `),
  ],
);

export type Vendor = typeof vendors.$inferSelect;
export type NewVendor = typeof vendors.$inferInsert;
