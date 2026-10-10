import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { mediaAssets } from './media-assets.js';

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    name: text('name').notNull(),

    slug: text('slug').notNull().unique('uq_categories_slug'),

    parentId: uuid('parent_id'),

    imageAssetId: uuid('image_asset_id').references(() => mediaAssets.id, { onDelete: 'restrict' }),

    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'fk_categories_parent_id',
      columns: [table.parentId],
      foreignColumns: [table.id],
    }).onDelete('restrict'),

    check('ck_categories_name', sql`length(btrim(${table.name})) > 0`),

    check('ck_categories_slug', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),

    check(
      'ck_categories_not_self_parent',
      sql`${table.parentId} IS NULL
                OR ${table.parentId} <> ${table.id}`,
    ),

    check('ck_categories_sort_order', sql`${table.sortOrder} >= 0`),

    index('idx_categories_parent_order').on(table.parentId, table.sortOrder, table.id),

    index('idx_categories_image_asset_id').on(table.imageAssetId),

    index('idx_categories_public_order').on(table.sortOrder, table.id).where(sql`
                ${table.isActive} = true
                AND ${table.deletedAt} IS NULL
            `),
  ],
);

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;
