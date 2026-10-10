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

export const regions = pgTable(
  'regions',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    code: text('code').notNull().unique('uq_regions_code'),

    slug: text('slug').notNull().unique('uq_regions_slug'),

    name: text('name').notNull(),

    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_regions_code', sql`length(btrim(${table.code})) > 0`),

    check('ck_regions_name', sql`length(btrim(${table.name})) > 0`),

    check('ck_regions_slug', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),

    check('ck_regions_sort_order', sql`${table.sortOrder} >= 0`),

    index('idx_regions_public_order')
      .on(table.sortOrder, table.id)
      .where(sql`${table.isActive} = true`),
  ],
);

export type Region = typeof regions.$inferSelect;
export type NewRegion = typeof regions.$inferInsert;
