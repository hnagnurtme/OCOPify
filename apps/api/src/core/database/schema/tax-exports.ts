import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from './users.js';
import { vendors } from './vendors.js';

/** Q54: Excel only this wave — TODO(tax-xml-format) adds 'XML' by migration. */
export type TaxExportFormat = 'EXCEL';

export type TaxExportStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

export type TaxValidationField = 'TAX_ID' | 'CCCD' | 'BANK_ACCOUNT' | 'ADDRESS';

export type TaxValidationSeverity = 'ERROR' | 'WARNING';

export type TaxValidationIssueStatus = 'OPEN' | 'RESOLVED' | 'IGNORED';

/**
 * One tax export run for a quarter (`YYYY-Qn`), plan/10 step 3e, migration
 * 0042. The file lives in object storage under `storageKey`. Admin mode only.
 */
export const taxExports = pgTable(
  'tax_exports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    periodQuarter: text('period_quarter').notNull(),
    format: text('format').$type<TaxExportFormat>().notNull().default('EXCEL'),
    status: text('status').$type<TaxExportStatus>().notNull().default('PENDING'),
    vendorCount: integer('vendor_count').notNull().default(0),
    storageKey: text('storage_key'),
    fileName: text('file_name'),
    errorMessage: text('error_message'),
    requestedByUserId: uuid('requested_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('ck_tax_exports_period_quarter', sql`${table.periodQuarter} ~ '^[0-9]{4}-Q[1-4]$'`),
    check('ck_tax_exports_format', sql`${table.format} IN ('EXCEL')`),
    check('ck_tax_exports_status', sql`${table.status} IN ('PENDING', 'COMPLETED', 'FAILED')`),
    check('ck_tax_exports_vendor_count', sql`${table.vendorCount} >= 0`),
    check(
      'ck_tax_exports_completed',
      sql`(${table.status} = 'PENDING' AND ${table.completedAt} IS NULL) OR (${table.status} = 'COMPLETED' AND ${table.completedAt} IS NOT NULL AND ${table.storageKey} IS NOT NULL) OR (${table.status} = 'FAILED' AND ${table.completedAt} IS NOT NULL AND length(btrim(coalesce(${table.errorMessage}, ''))) > 0)`,
    ),
    index('idx_tax_exports_period').on(table.periodQuarter, table.createdAt),
    index('idx_tax_exports_requested_by').on(table.requestedByUserId),
  ],
);

/**
 * A tax-data problem on one vendor for one quarter. One OPEN issue per
 * (vendor, quarter, field, code). `detail` must describe the problem without
 * repeating a CCCD or account number. Admin mode only.
 */
export const taxValidationIssues = pgTable(
  'tax_validation_issues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    periodQuarter: text('period_quarter').notNull(),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'restrict' }),
    field: text('field').$type<TaxValidationField>().notNull(),
    issueCode: text('issue_code').notNull(),
    severity: text('severity').$type<TaxValidationSeverity>().notNull().default('ERROR'),
    status: text('status').$type<TaxValidationIssueStatus>().notNull().default('OPEN'),
    detail: text('detail'),
    resolutionNote: text('resolution_note'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    detectedAt: timestamp('detected_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'ck_tax_validation_issues_period_quarter',
      sql`${table.periodQuarter} ~ '^[0-9]{4}-Q[1-4]$'`,
    ),
    check(
      'ck_tax_validation_issues_field',
      sql`${table.field} IN ('TAX_ID', 'CCCD', 'BANK_ACCOUNT', 'ADDRESS')`,
    ),
    check('ck_tax_validation_issues_code', sql`${table.issueCode} ~ '^[A-Z][A-Z0-9_]*$'`),
    check('ck_tax_validation_issues_severity', sql`${table.severity} IN ('ERROR', 'WARNING')`),
    check(
      'ck_tax_validation_issues_status',
      sql`${table.status} IN ('OPEN', 'RESOLVED', 'IGNORED')`,
    ),
    check(
      'ck_tax_validation_issues_resolution',
      sql`(${table.resolvedAt} IS NULL) = (${table.resolvedByUserId} IS NULL) AND ((${table.status} = 'OPEN') = (${table.resolvedAt} IS NULL))`,
    ),
    check(
      'ck_tax_validation_issues_ignore_note',
      sql`${table.status} <> 'IGNORED' OR length(btrim(coalesce(${table.resolutionNote}, ''))) > 0`,
    ),
    uniqueIndex('uq_tax_validation_issues_open')
      .on(table.vendorId, table.periodQuarter, table.field, table.issueCode)
      .where(sql`${table.status} = 'OPEN'`),
    index('idx_tax_validation_issues_period_status').on(table.periodQuarter, table.status),
    index('idx_tax_validation_issues_vendor').on(table.vendorId),
    index('idx_tax_validation_issues_resolved_by')
      .on(table.resolvedByUserId)
      .where(sql`${table.resolvedByUserId} IS NOT NULL`),
  ],
);

export type TaxExport = typeof taxExports.$inferSelect;
export type NewTaxExport = typeof taxExports.$inferInsert;
export type TaxValidationIssue = typeof taxValidationIssues.$inferSelect;
export type NewTaxValidationIssue = typeof taxValidationIssues.$inferInsert;
