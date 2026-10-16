import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { provinces } from './provinces.js';
import { users } from './users.js';

export const userAddresses = pgTable(
  'user_addresses',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),

    recipientName: text('recipient_name').notNull(),

    recipientPhone: text('recipient_phone').notNull(),

    provinceId: uuid('province_id')
      .notNull()
      .references(() => provinces.id, { onDelete: 'restrict' }),

    provinceName: text('province_name').notNull(),

    districtName: text('district_name'),

    wardName: text('ward_name').notNull(),

    streetAddress: text('street_address').notNull(),

    addressType: text('address_type').$type<'HOME' | 'OFFICE'>().notNull().default('HOME'),

    isDefault: boolean('is_default').notNull().default(false),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check('ck_user_addresses_recipient_name', sql`length(btrim(${table.recipientName})) > 0`),
    check('ck_user_addresses_recipient_phone', sql`length(btrim(${table.recipientPhone})) >= 8`),
    check('ck_user_addresses_ward_name', sql`length(btrim(${table.wardName})) > 0`),
    check('ck_user_addresses_street_address', sql`length(btrim(${table.streetAddress})) > 0`),
    check('ck_user_addresses_address_type', sql`${table.addressType} IN ('HOME', 'OFFICE')`),

    index('idx_user_addresses_user_id').on(table.userId),
    index('idx_user_addresses_province_id').on(table.provinceId),

    uniqueIndex('uq_user_addresses_one_default')
      .on(table.userId)
      .where(sql`${table.isDefault} = true AND ${table.deletedAt} IS NULL`),
  ],
);

export type UserAddress = typeof userAddresses.$inferSelect;
export type NewUserAddress = typeof userAddresses.$inferInsert;
