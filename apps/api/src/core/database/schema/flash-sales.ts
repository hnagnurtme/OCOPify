import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export type FlashSaleStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export const flashSales = pgTable(
  'flash_sales',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    name: text('name').notNull(),

    slug: text('slug').notNull().unique('uq_flash_sales_slug'),

    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),

    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),

    status: text('status').$type<FlashSaleStatus>().notNull().default('DRAFT'),

    publishedAt: timestamp('published_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('ck_flash_sales_name', sql`length(btrim(${table.name})) > 0`),

    check('ck_flash_sales_slug', sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),

    check('ck_flash_sales_status', sql`${table.status} IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')`),

    check('ck_flash_sales_schedule', sql`${table.endsAt} > ${table.startsAt}`),

    check(
      'ck_flash_sales_published_at',
      sql`${table.status} <> 'PUBLISHED'
          OR ${table.publishedAt} IS NOT NULL`,
    ),

    check(
      'ck_flash_sales_deleted_status',
      sql`${table.deletedAt} IS NULL
          OR ${table.status} = 'ARCHIVED'`,
    ),

    index('idx_flash_sales_published_schedule').on(table.startsAt, table.endsAt).where(sql`
        ${table.status} = 'PUBLISHED'
        AND ${table.deletedAt} IS NULL
      `),
  ],
);

export type FlashSale = typeof flashSales.$inferSelect;
export type NewFlashSale = typeof flashSales.$inferInsert;
