import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { provinces } from './provinces.js';

/**
 * A commune-level unit: phường, xã or thị trấn.
 *
 * The level directly below a province, with nothing between the two. The
 * district tier was removed from the administrative map, which is why the
 * province list this table hangs off is the 34-province one — see
 * `docs/ai/decisions/0002-dia-chi-lay-hang-hai-cap.md`.
 */
export const wards = pgTable(
  'wards',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    /** The official code, unique nationwide, so a seed can upsert by it. */
    code: text('code').notNull().unique('uq_wards_code'),

    name: text('name').notNull(),

    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, {
        onDelete: 'restrict',
      }),

    isActive: boolean('is_active').notNull().default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_wards_code', sql`length(btrim(${table.code})) > 0`),

    check('ck_wards_name', sql`length(btrim(${table.name})) > 0`),

    index('idx_wards_province_id').on(table.provinceId),

    // The address step asks for the wards of one province, ordered by name.
    index('idx_wards_public_name')
      .on(table.provinceId, table.name, table.id)
      .where(sql`${table.isActive} = true`),
  ],
);

export type Ward = typeof wards.$inferSelect;
export type NewWard = typeof wards.$inferInsert;
