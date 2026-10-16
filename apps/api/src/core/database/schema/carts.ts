import { sql } from 'drizzle-orm';
import { check, index, pgTable, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { browsingSessions } from './browsing-sessions.js';
import { platformVouchers } from './platform-vouchers.js';
import { userAddresses } from './user-addresses.js';
import { users } from './users.js';

export const carts = pgTable(
  'carts',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),

    browsingSessionId: uuid('browsing_session_id').references(() => browsingSessions.id, {
      onDelete: 'set null',
    }),

    selectedAddressId: uuid('selected_address_id').references(() => userAddresses.id, {
      onDelete: 'set null',
    }),

    appliedPlatformVoucherId: uuid('applied_platform_voucher_id').references(
      () => platformVouchers.id,
      { onDelete: 'set null' },
    ),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_carts_owner_present',
      sql`${table.userId} IS NOT NULL OR ${table.browsingSessionId} IS NOT NULL`,
    ),

    uniqueIndex('uq_carts_user_id')
      .on(table.userId)
      .where(sql`${table.userId} IS NOT NULL`),

    uniqueIndex('uq_carts_guest_session_id')
      .on(table.browsingSessionId)
      .where(sql`${table.browsingSessionId} IS NOT NULL AND ${table.userId} IS NULL`),

    index('idx_carts_selected_address_id').on(table.selectedAddressId),
    index('idx_carts_applied_platform_voucher_id').on(table.appliedPlatformVoucherId),
  ],
);

export type Cart = typeof carts.$inferSelect;
export type NewCart = typeof carts.$inferInsert;
