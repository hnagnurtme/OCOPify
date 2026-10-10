import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { regions } from './regions.js';

export const provinces = pgTable(
  'provinces',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    code: text('code').notNull().unique('uq_provinces_code'),

    name: text('name').notNull(),

    regionId: uuid('region_id')
      .notNull()
      .references(() => regions.id, {
        onDelete: 'restrict',
      }),

    isActive: boolean('is_active').notNull().default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_provinces_code', sql`length(btrim(${table.code})) > 0`),

    check('ck_provinces_name', sql`length(btrim(${table.name})) > 0`),

    index('idx_provinces_region_id').on(table.regionId),

    index('idx_provinces_public_name')
      .on(table.name, table.id)
      .where(sql`${table.isActive} = true`),
  ],
);

export type Province = typeof provinces.$inferSelect;
export type NewProvince = typeof provinces.$inferInsert;
