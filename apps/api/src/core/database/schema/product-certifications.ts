import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { mediaAssets } from './media-assets.js';
import { products } from './products.js';
import { users } from './users.js';

export type ProductCertificationStatus = 'PENDING' | 'VERIFIED' | 'REVOKED';

export const productCertifications = pgTable(
  'product_certifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),

    productId: uuid('product_id').notNull(),

    vendorId: uuid('vendor_id').notNull(),

    starRating: integer('star_rating').notNull(),

    certificateNumber: text('certificate_number').notNull(),

    issuingAuthority: text('issuing_authority').notNull(),

    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull(),

    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),

    documentAssetId: uuid('document_asset_id')
      .notNull()
      .references(() => mediaAssets.id, { onDelete: 'restrict' }),

    status: text('status').$type<ProductCertificationStatus>().notNull().default('PENDING'),

    isCurrent: boolean('is_current').notNull().default(false),

    verifiedByUserId: uuid('verified_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),

    verifiedAt: timestamp('verified_at', { withTimezone: true }),

    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),

    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),

    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'fk_product_certifications_product_vendor',
      columns: [table.productId, table.vendorId],
      foreignColumns: [products.id, products.vendorId],
    }).onDelete('restrict'),

    check(
      'ck_product_certifications_status',
      sql`${table.status} IN ('PENDING', 'VERIFIED', 'REVOKED')`,
    ),

    check('ck_product_certifications_star_rating', sql`${table.starRating} IN (3, 4, 5)`),

    check('ck_product_certifications_number', sql`length(btrim(${table.certificateNumber})) > 0`),

    check('ck_product_certifications_authority', sql`length(btrim(${table.issuingAuthority})) > 0`),

    check('ck_product_certifications_dates', sql`${table.expiresAt} > ${table.issuedAt}`),

    check(
      'ck_product_certifications_verification',
      sql`
        (
          ${table.status} = 'PENDING'
          AND ${table.verifiedByUserId} IS NULL
          AND ${table.verifiedAt} IS NULL
        )
        OR (
          ${table.status} IN ('VERIFIED', 'REVOKED')
          AND ${table.verifiedByUserId} IS NOT NULL
          AND ${table.verifiedAt} IS NOT NULL
        )
      `,
    ),

    check(
      'ck_product_certifications_current',
      sql`
        NOT ${table.isCurrent}
        OR (
          ${table.status} = 'VERIFIED'
          AND ${table.deletedAt} IS NULL
        )
      `,
    ),

    uniqueIndex('uq_product_certifications_current').on(table.productId).where(sql`
        ${table.isCurrent} = true
        AND ${table.deletedAt} IS NULL
      `),

    index('idx_product_certifications_product_vendor').on(table.productId, table.vendorId),

    index('idx_product_certifications_vendor_id').on(table.vendorId),

    index('idx_product_certifications_document_asset_id').on(table.documentAssetId),

    index('idx_product_certifications_verified_by_user_id').on(table.verifiedByUserId),
  ],
);

export type ProductCertification = typeof productCertifications.$inferSelect;

export type NewProductCertification = typeof productCertifications.$inferInsert;
