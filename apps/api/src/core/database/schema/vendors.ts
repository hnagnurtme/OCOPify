import { sql } from 'drizzle-orm';
import { boolean, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * A selling organisation. This is the root of every isolation decision: the
 * value of `app.vendor_id` in an RLS policy is one of these ids.
 */
export const vendors = pgTable(
  'vendors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique('uq_vendors_slug'),
    isActive: boolean('is_active').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    // The storefront branch of vendors_access_policy filters on is_active, and
    // a policy predicate runs on every single query against the table.
    index('idx_vendors_is_active').on(table.isActive),
    index('idx_vendors_deleted_at')
      .on(table.deletedAt)
      .where(sql`deleted_at IS NULL`),
  ],
);

export type Vendor = typeof vendors.$inferSelect;
export type NewVendor = typeof vendors.$inferInsert;
