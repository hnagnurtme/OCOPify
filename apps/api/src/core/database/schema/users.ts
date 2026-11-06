import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import type { PlatformDesk } from '@repo/shared-types';

import { vendors } from './vendors.js';

/**
 * `role` is text plus a CHECK rather than a pgEnum: adding a value to a
 * Postgres enum is a migration that cannot run inside a transaction on older
 * versions and cannot be reverted, whereas a CHECK is an ordinary edit
 * (docs/rules/03-database-drizzle.md B6).
 */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull().unique('uq_users_email'),
    /** Argon2id digest. The plaintext never leaves the request handler. */
    passwordHash: text('password_hash').notNull(),
    fullName: text('full_name').notNull(),
    phoneNumber: text('phone_number'),
    gender: text('gender'),
    dateOfBirth: text('date_of_birth'),
    avatarUrl: text('avatar_url'),
    role: text('role').notNull().default('CUSTOMER'),
    /**
     * The desk a `PLATFORM_ADMIN` works at (DR-0043). NULL is the full
     * platform admin, who keeps `manage all`; any other role must leave it NULL.
     */
    platformDesk: text('platform_desk').$type<PlatformDesk>(),
    vendorId: uuid('vendor_id').references(() => vendors.id, { onDelete: 'restrict' }),
    isActive: boolean('is_active').notNull().default(true),
    isEmailVerified: boolean('is_email_verified').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'ck_users_role',
      sql`${table.role} IN ('PLATFORM_ADMIN', 'VENDOR_ADMIN', 'VENDOR_STAFF', 'CUSTOMER')`,
    ),
    check(
      'ck_users_gender',
      sql`${table.gender} IS NULL OR ${table.gender} IN ('MALE', 'FEMALE', 'OTHER')`,
    ),
    // A vendor role without a vendor (or a customer with one) would make the
    // access mode derived at login ambiguous.
    check(
      'ck_users_vendor_role',
      sql`(${table.role} IN ('VENDOR_ADMIN', 'VENDOR_STAFF')) = (${table.vendorId} IS NOT NULL)`,
    ),
    check(
      'ck_users_platform_desk',
      sql`${table.platformDesk} IS NULL OR ${table.platformDesk} IN ('COMPLIANCE', 'FINANCE', 'DISPUTE')`,
    ),
    check(
      'ck_users_platform_desk_role',
      sql`${table.platformDesk} IS NULL OR ${table.role} = 'PLATFORM_ADMIN'`,
    ),
    index('idx_users_vendor_id').on(table.vendorId),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
