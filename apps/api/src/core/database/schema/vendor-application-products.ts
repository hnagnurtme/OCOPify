import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { vendorApplicationDocuments } from './vendor-application-documents.js';
import { vendorApplications } from './vendor-applications.js';

// Lưu trữ danh sách sản phẩm OCOP đăng ký sơ bộ của chủ thể
export const vendorApplicationProducts = pgTable(
  'vendor_application_products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => vendorApplications.id, { onDelete: 'cascade' }),
    productName: text('product_name').notNull(),
    starRating: integer('star_rating').notNull(),
    certificateNumber: text('certificate_number').notNull(),
    issuingAuthority: text('issuing_authority').notNull(),
    issuedDate: timestamp('issued_date', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    documentFileId: uuid('document_file_id').references(() => vendorApplicationDocuments.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_vendor_app_products_star',
      sql`${table.starRating} >= 3 AND ${table.starRating} <= 5`,
    ),
    index('idx_vendor_app_products_app_id').on(table.applicationId),
  ],
);

export type VendorApplicationProduct = typeof vendorApplicationProducts.$inferSelect;
export type NewVendorApplicationProduct = typeof vendorApplicationProducts.$inferInsert;
