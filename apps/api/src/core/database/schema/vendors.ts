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

import { type VendorOperationalStatus, type EntityType } from '@repo/shared-types';

/**
 * A selling organisation. This is the root of every isolation decision: the
 * value of `app.vendor_id` in an RLS policy is one of these ids.
 */
export const vendors = pgTable(
  'vendors',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    displayName: text('display_name'),
    slug: text('slug').notNull().unique('uq_vendors_slug'),
    entityType: text('entity_type').$type<EntityType>(),
    taxId: text('tax_id'),
    hotline: text('hotline'),
    legalRepresentativeName: text('legal_representative_name'),
    addressProvince: text('address_province'),
    addressDistrict: text('address_district'),
    addressWard: text('address_ward'),
    addressDetail: text('address_detail'),
    operationalStatus: text('operational_status')
      .$type<VendorOperationalStatus>()
      .notNull()
      .default('ONBOARDING'),
    isActive: boolean('is_active').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    // The storefront branch of vendors_access_policy filters on is_active, and
    // a policy predicate runs on every single query against the table.
    check(
      'ck_vendors_operational_status',
      sql`${table.operationalStatus} IN ('ONBOARDING', 'READY_FOR_SALE', 'OFFLINE')`,
    ),
    index('idx_vendors_is_active').on(table.isActive),
    index('idx_vendors_tax_id').on(table.taxId),
    uniqueIndex('uq_vendors_tax_id')
      .on(table.taxId)
      .where(sql`${table.taxId} IS NOT NULL`),
    index('idx_vendors_deleted_at')
      .on(table.deletedAt)
      .where(sql`deleted_at IS NULL`),
  ],
);

export type Vendor = typeof vendors.$inferSelect;
export type NewVendor = typeof vendors.$inferInsert;
