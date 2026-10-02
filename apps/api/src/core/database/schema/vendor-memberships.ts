import { sql } from 'drizzle-orm';
import { check, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { type VendorMembershipRole, type VendorMembershipStatus } from '@repo/shared-types';

import { users } from './users.js';
import { vendors } from './vendors.js';

// Lưu trữ quan hệ giữa User và Vendor (ReBAC)
export const vendorMemberships = pgTable(
  'vendor_memberships',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    role: text('role').$type<VendorMembershipRole>().notNull().default('OWNER'),
    status: text('status').$type<VendorMembershipStatus>().notNull().default('ACTIVE'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_vendor_memberships_role', sql`${table.role} IN ('OWNER', 'ADMIN', 'STAFF')`),
    check(
      'ck_vendor_memberships_status',
      sql`${table.status} IN ('ACTIVE', 'SUSPENDED', 'REVOKED')`,
    ),
    uniqueIndex('uq_vendor_memberships_user_vendor').on(table.userId, table.vendorId),
    index('idx_vendor_memberships_vendor_id').on(table.vendorId),
    index('idx_vendor_memberships_user_id').on(table.userId),
  ],
);

export type VendorMembership = typeof vendorMemberships.$inferSelect;
export type NewVendorMembership = typeof vendorMemberships.$inferInsert;
