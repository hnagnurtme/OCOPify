import { sql } from 'drizzle-orm';
import { boolean, check, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { type ApplicationStatus, type EntityType } from '@repo/shared-types';

import { users } from './users.js';
import { vendors } from './vendors.js';

// Lưu trữ toàn bộ hồ sơ nộp đăng ký mở gian hàng OCOP của người dùng
export const vendorApplications = pgTable(
  'vendor_applications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicantUserId: uuid('applicant_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: text('status').$type<ApplicationStatus>().notNull().default('DRAFT'),
    entityType: text('entity_type').$type<EntityType>().notNull(),
    legalName: text('legal_name').notNull(),
    brandName: text('brand_name'),
    taxId: text('tax_id').notNull(),
    hotline: text('hotline').notNull(),
    /*
     * Order notifications go out over Zalo, which only works if the hotline is
     * registered there. A claim by the applicant, not something the platform
     * verifies — hence a flag rather than a verified_at timestamp.
     */
    hotlineZaloEnabled: boolean('hotline_zalo_enabled').notNull().default(false),
    legalRepName: text('legal_rep_name').notNull(),
    legalRepCccd: text('legal_rep_cccd').notNull(),
    addressProvince: text('address_province').notNull(),
    addressDistrict: text('address_district').notNull(),
    addressWard: text('address_ward').notNull(),
    addressDetail: text('address_detail').notNull(),
    /*
     * The pickup point is a full address, not one free-text line: a courier
     * integration cannot work with the detail line alone. Two administrative
     * levels, province then ward, because the district tier no longer exists
     * (docs/ai/decisions/0002-dia-chi-lay-hang-hai-cap.md). All three are
     * nullable together — left empty, the legal seat above is the pickup point.
     */
    pickupAddressProvince: text('pickup_address_province'),
    pickupAddressWard: text('pickup_address_ward'),
    pickupAddressDetail: text('pickup_address_detail'),
    /*
     * The bank the payout goes to, by code, plus the name as it read when the
     * application was submitted. Both: the code is what a transfer integration
     * needs, and the name is part of the evidence this application holds, so a
     * later rename in the catalogue must not rewrite a submitted record.
     */
    bankCode: text('bank_code'),
    bankName: text('bank_name'),
    bankAccountNumber: text('bank_account_number'),
    bankAccountHolder: text('bank_account_holder'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    reviewDueAt: timestamp('review_due_at', { withTimezone: true }),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    needInfoMessage: text('need_info_message'),
    requestedChanges: jsonb('requested_changes').$type<{
      fields?: string[] | undefined;
      documents?: string[] | undefined;
    }>(),
    approvedVendorId: uuid('approved_vendor_id').references(() => vendors.id),
    previousApplicationId: uuid('previous_application_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_vendor_applications_status',
      sql`${table.status} IN ('DRAFT', 'SUBMITTED', 'NEED_INFO', 'RESUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN')`,
    ),
    check(
      'ck_vendor_applications_entity_type',
      sql`${table.entityType} IN ('COOPERATIVE', 'SME', 'COOPERATIVE_GROUP', 'HOUSEHOLD_BUSINESS')`,
    ),
    index('idx_vendor_applications_applicant').on(table.applicantUserId),
    index('idx_vendor_applications_status').on(table.status),
    index('idx_vendor_applications_review_due').on(table.reviewDueAt),
    index('idx_vendor_applications_tax_id').on(table.taxId),
  ],
);

export type VendorApplication = typeof vendorApplications.$inferSelect;
export type NewVendorApplication = typeof vendorApplications.$inferInsert;
