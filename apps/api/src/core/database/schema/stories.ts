import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { mediaAssets } from './media-assets.js';
import { provinces } from './provinces.js';
import { vendors } from './vendors.js';

export type StoryStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export const stories = pgTable(
  'stories',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    title: text('title').notNull(),

    slug: text('slug').notNull().unique('uq_stories_slug'),

    excerpt: text('excerpt').notNull(),

    body: text('body').notNull(),

    coverAssetId: uuid('cover_asset_id')
      .notNull()
      .references(() => mediaAssets.id, { onDelete: 'restrict' }),

    vendorId: uuid('vendor_id').references(() => vendors.id, { onDelete: 'restrict' }),

    provinceId: uuid('province_id').references(() => provinces.id, { onDelete: 'restrict' }),

    isFeatured: boolean('is_featured').notNull().default(false),

    featuredSortOrder: integer('featured_sort_order').notNull().default(0),

    status: text('status').$type<StoryStatus>().notNull().default('DRAFT'),

    publishedAt: timestamp('published_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('ck_stories_title', sql`length(btrim(${table.title})) > 0`),

    check('ck_stories_excerpt', sql`length(btrim(${table.excerpt})) > 0`),

    check('ck_stories_body', sql`length(btrim(${table.body})) > 0`),

    check('ck_stories_slug', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),

    check('ck_stories_status', sql`${table.status} IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')`),

    check('ck_stories_featured_sort_order', sql`${table.featuredSortOrder} >= 0`),

    check(
      'ck_stories_published_at',
      sql`${table.status} <> 'PUBLISHED'
          OR ${table.publishedAt} IS NOT NULL`,
    ),

    check(
      'ck_stories_deleted_status',
      sql`${table.deletedAt} IS NULL
          OR ${table.status} = 'ARCHIVED'`,
    ),

    index('idx_stories_cover_asset_id').on(table.coverAssetId),

    index('idx_stories_vendor_id').on(table.vendorId),

    index('idx_stories_province_id').on(table.provinceId),

    index('idx_stories_published').on(table.publishedAt, table.id).where(sql`
        ${table.status} = 'PUBLISHED'
        AND ${table.deletedAt} IS NULL
      `),

    index('idx_stories_featured').on(table.featuredSortOrder, table.id).where(sql`
        ${table.status} = 'PUBLISHED'
        AND ${table.isFeatured} = true
        AND ${table.deletedAt} IS NULL
      `),
  ],
);

export type Story = typeof stories.$inferSelect;
export type NewStory = typeof stories.$inferInsert;
