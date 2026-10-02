import { sql } from 'drizzle-orm';
import { bigint, check, index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { type DocumentType } from '@repo/shared-types';

import { vendorApplications } from './vendor-applications.js';

// Lưu trữ metadata của các tài liệu đính kèm (ĐKKD, CCCD, Quyết định OCOP...)
export const vendorApplicationDocuments = pgTable(
  'vendor_application_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicationId: uuid('application_id')
      .notNull()
      .references(() => vendorApplications.id, { onDelete: 'cascade' }),
    documentType: text('document_type').$type<DocumentType>().notNull(),
    storageKey: text('storage_key').notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: bigint('file_size_bytes', { mode: 'number' }).notNull(),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_vendor_app_doc_type',
      sql`${table.documentType} IN ('BUSINESS_LICENSE', 'TAX_CERTIFICATE', 'CCCD_FRONT', 'CCCD_BACK', 'OCOP_CERTIFICATE', 'STORE_LOGO', 'STORE_COVER', 'OTHER')`,
    ),
    index('idx_vendor_app_documents_app_id').on(table.applicationId),
  ],
);

export type VendorApplicationDocument = typeof vendorApplicationDocuments.$inferSelect;
export type NewVendorApplicationDocument = typeof vendorApplicationDocuments.$inferInsert;
