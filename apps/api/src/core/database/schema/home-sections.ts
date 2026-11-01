import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { products } from './products.js';

/** What a section looks like on the home page (Figma 449:23138, Q39). */
export type HomeSectionDisplayType = 'CAROUSEL' | 'FLASH_SALE' | 'BRAND_LIST';

/** How a section picks its products. Only hand-picked exists for now. */
export type HomeSectionSelectionMode = 'MANUAL';

/**
 * A block of the home page managed from `/admin/storefront` (plan/09 Q39).
 * `FLASH_SALE` and `BRAND_LIST` render from the active flash sale and the
 * featured vendors, so only `CAROUSEL` reads `home_section_products`.
 */
export const homeSections = pgTable(
  'home_sections',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    title: text('title').notNull(),

    displayType: text('display_type').$type<HomeSectionDisplayType>().notNull(),

    maxItems: integer('max_items').notNull(),

    selectionMode: text('selection_mode')
      .$type<HomeSectionSelectionMode>()
      .notNull()
      .default('MANUAL'),

    sortOrder: integer('sort_order').notNull().default(0),

    isPublished: boolean('is_published').notNull().default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_home_sections_title', sql`length(btrim(${table.title})) > 0`),
    check(
      'ck_home_sections_display_type',
      sql`${table.displayType} IN ('CAROUSEL', 'FLASH_SALE', 'BRAND_LIST')`,
    ),
    check('ck_home_sections_max_items', sql`${table.maxItems} BETWEEN 1 AND 50`),
    check('ck_home_sections_selection_mode', sql`${table.selectionMode} IN ('MANUAL')`),
    check('ck_home_sections_sort_order', sql`${table.sortOrder} >= 0`),
    index('idx_home_sections_published_sort').on(table.isPublished, table.sortOrder),
  ],
);

export const homeSectionProducts = pgTable(
  'home_section_products',
  {
    sectionId: uuid('section_id')
      .notNull()
      .references(() => homeSections.id, { onDelete: 'cascade' }),

    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),

    sortOrder: integer('sort_order').notNull().default(0),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: 'pk_home_section_products', columns: [table.sectionId, table.productId] }),
    check('ck_home_section_products_sort_order', sql`${table.sortOrder} >= 0`),
    index('idx_home_section_products_section_sort').on(table.sectionId, table.sortOrder),
    index('idx_home_section_products_product_id').on(table.productId),
  ],
);

export type HomeSection = typeof homeSections.$inferSelect;
export type NewHomeSection = typeof homeSections.$inferInsert;
export type HomeSectionProduct = typeof homeSectionProducts.$inferSelect;
export type NewHomeSectionProduct = typeof homeSectionProducts.$inferInsert;
