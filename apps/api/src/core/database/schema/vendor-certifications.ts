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

import { mediaAssets } from './media-assets.js';
import { users } from './users.js';
import { vendors } from './vendors.js';

export type VendorCertificationType =
  'FOOD_SAFETY' | 'ORGANIC' | 'VIETGAP' | 'HACCP' | 'ISO' | 'OTHER';

export type VendorCertificationStatus = 'DRAFT' | 'PENDING' | 'VERIFIED' | 'REJECTED' | 'REVOKED';

/**
 * A paper issued to the production site, not to one product.
 *
 * `product_certifications` models the OCOP stars of a single product, which is
 * the right shape for stars — they are awarded per product. A food-safety
 * licence is awarded to the cooperative and covers everything made there, so it
 * carries `vendor_id` and a `certification_type` where the other table carries
 * `product_id` and `star_rating` (plan/07 §3.1, DR-0025 Q29).
 */
export const vendorCertifications = pgTable(
  'vendor_certifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    certificationType: text('certification_type').$type<VendorCertificationType>().notNull(),
    certificateNumber: text('certificate_number').notNull(),
    issuingAuthority: text('issuing_authority').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    documentAssetId: uuid('document_asset_id')
      .notNull()
      .references(() => mediaAssets.id, { onDelete: 'restrict' }),
    status: text('status').$type<VendorCertificationStatus>().notNull().default('DRAFT'),
    isCurrent: boolean('is_current').notNull().default(false),
    verifiedByUserId: uuid('verified_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'ck_vendor_certifications_type',
      sql`${table.certificationType} IN ('FOOD_SAFETY', 'ORGANIC', 'VIETGAP', 'HACCP', 'ISO', 'OTHER')`,
    ),
    check(
      'ck_vendor_certifications_status',
      sql`${table.status} IN ('DRAFT', 'PENDING', 'VERIFIED', 'REJECTED', 'REVOKED')`,
    ),
    check('ck_vendor_certifications_validity_window', sql`${table.expiresAt} > ${table.issuedAt}`),
    check('ck_vendor_certifications_number', sql`length(btrim(${table.certificateNumber})) > 0`),
    check('ck_vendor_certifications_authority', sql`length(btrim(${table.issuingAuthority})) > 0`),
    // One paper of each kind in force at a time; approving a renewal demotes
    // the previous one inside the same transaction.
    uniqueIndex('uq_vendor_certifications_current')
      .on(table.vendorId, table.certificationType)
      .where(sql`${table.isCurrent} = true AND ${table.deletedAt} IS NULL`),
    index('idx_vendor_certifications_vendor_status').on(table.vendorId, table.status),
    index('idx_vendor_certifications_expires_at').on(table.expiresAt),
  ],
);

export type VendorCertification = typeof vendorCertifications.$inferSelect;
export type NewVendorCertification = typeof vendorCertifications.$inferInsert;
