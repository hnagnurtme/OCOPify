import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { mediaAssets } from './media-assets.js';

export type BannerStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export type BannerTargetType = 'PRODUCT' | 'VENDOR' | 'STORY' | 'CATEGORY' | 'CATALOG';

export interface BannerTargetValue {
  productSlug?: string;
  vendorSlug?: string;
  storySlug?: string;
  categorySlug?: string;
  regionCode?: string;
  provinceCode?: string;
  ocopStarRating?: 3 | 4 | 5;
  isFeatured?: boolean;
}

export const banners = pgTable(
  'banners',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    title: text('title').notNull(),

    description: text('description').notNull().default(''),

    desktopAssetId: uuid('desktop_asset_id')
      .notNull()
      .references(() => mediaAssets.id, { onDelete: 'restrict' }),

    mobileAssetId: uuid('mobile_asset_id').references(() => mediaAssets.id, {
      onDelete: 'restrict',
    }),

    ctaLabel: text('cta_label'),

    targetType: text('target_type').$type<BannerTargetType>(),

    targetValue: jsonb('target_value').$type<BannerTargetValue>(),

    placement: text('placement').$type<'HOME_HERO'>().notNull().default('HOME_HERO'),

    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),

    endsAt: timestamp('ends_at', { withTimezone: true }),

    sortOrder: integer('sort_order').notNull().default(0),

    status: text('status').$type<BannerStatus>().notNull().default('DRAFT'),

    publishedAt: timestamp('published_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('ck_banners_title', sql`length(btrim(${table.title})) > 0`),

    check('ck_banners_placement', sql`${table.placement} = 'HOME_HERO'`),

    check('ck_banners_status', sql`${table.status} IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')`),

    check(
      'ck_banners_schedule',
      sql`${table.endsAt} IS NULL OR ${table.endsAt} > ${table.startsAt}`,
    ),

    check('ck_banners_sort_order', sql`${table.sortOrder} >= 0`),

    check(
      'ck_banners_published_at',
      sql`${table.status} <> 'PUBLISHED'
          OR ${table.publishedAt} IS NOT NULL`,
    ),

    check(
      'ck_banners_deleted_status',
      sql`${table.deletedAt} IS NULL
          OR ${table.status} = 'ARCHIVED'`,
    ),

    check(
      'ck_banners_cta',
      sql`
        (
          ${table.ctaLabel} IS NULL
          AND ${table.targetType} IS NULL
          AND ${table.targetValue} IS NULL
        )
        OR (
          ${table.ctaLabel} IS NOT NULL
          AND length(btrim(${table.ctaLabel})) > 0
          AND ${table.targetType} IS NOT NULL
          AND ${table.targetType} IN (
            'PRODUCT', 'VENDOR', 'STORY', 'CATEGORY', 'CATALOG'
          )
          AND ${table.targetValue} IS NOT NULL
          AND jsonb_typeof(${table.targetValue}) = 'object'
        )
      `,
    ),

    index('idx_banners_desktop_asset_id').on(table.desktopAssetId),

    index('idx_banners_mobile_asset_id').on(table.mobileAssetId),

    index('idx_banners_public_placement_sort').on(table.placement, table.sortOrder, table.id)
      .where(sql`
        ${table.status} = 'PUBLISHED'
        AND ${table.deletedAt} IS NULL
      `),
  ],
);

export type Banner = typeof banners.$inferSelect;
export type NewBanner = typeof banners.$inferInsert;
