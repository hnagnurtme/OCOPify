import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  TAX_ISSUE_STATUSES,
  TAX_VALIDATION_FIELDS,
  TAX_VALIDATION_SEVERITIES,
} from './admin-finance.constants.js';

/* Step 4e responses — "Kê khai thuế" and "Kiểm tra dữ liệu báo cáo thuế" (DR-0045 §8). */

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export const TaxReportRowSchema = z.object({
  vendorId: z.string(),
  vendorName: z.string(),
  entityType: z.union([z.string(), z.null()]),
  taxId: z.union([z.string(), z.null()]),
  address: z.union([z.string(), z.null()]),
  /** `sub_order_value_minor` of sub-orders delivered in the quarter. */
  revenueMinor: z.number().int(),
  orderCount: z.number().int(),
  commissionMinor: z.number().int(),
  /** Household businesses only; 0 for entities that self-declare. */
  vatWithheldMinor: z.number().int(),
  pitWithheldMinor: z.number().int(),
  openIssueCount: z.number().int(),
  openErrorCount: z.number().int(),
});

export const TaxReportTotalsSchema = z.object({
  vendorCount: z.number().int(),
  revenueMinor: z.number().int(),
  vatWithheldMinor: z.number().int(),
  pitWithheldMinor: z.number().int(),
  vendorsWithErrors: z.number().int(),
});

export const TaxReportSchema = z.object({
  quarter: z.string(),
  totals: TaxReportTotalsSchema,
  /** Basis points used for household withholding (1% VAT, 0.5% PIT). */
  rates: z.object({ vatBps: z.number().int(), pitBps: z.number().int() }),
});

export const TaxIssueSchema = z.object({
  id: z.string(),
  quarter: z.string(),
  vendor: z.object({ id: z.string(), name: z.string() }),
  field: z.enum(TAX_VALIDATION_FIELDS),
  issueCode: z.string(),
  severity: z.enum(TAX_VALIDATION_SEVERITIES),
  status: z.enum(TAX_ISSUE_STATUSES),
  detail: z.union([z.string(), z.null()]),
  resolutionNote: z.union([z.string(), z.null()]),
  resolvedAt: z.union([z.string(), z.null()]),
  detectedAt: z.string(),
});

export const TaxAuditEntrySchema = z.object({
  id: z.string(),
  action: z.string(),
  resourceType: z.string(),
  resourceId: z.union([z.string(), z.null()]),
  actorEmail: z.union([z.string(), z.null()]),
  afterState: z.union([z.record(z.string(), z.unknown()), z.null()]),
  createdAt: z.string(),
});

/** Figma 312:18046 — one shop's tax file. */
export const TaxVendorDetailSchema = z.object({
  quarter: z.string(),
  report: TaxReportRowSchema,
  profile: z.object({
    legalRepresentativeName: z.union([z.string(), z.null()]),
    /** Masked: `••••1234`. */
    cccdMasked: z.union([z.string(), z.null()]),
    bankName: z.union([z.string(), z.null()]),
    bankAccountMasked: z.union([z.string(), z.null()]),
    bankAccountHolder: z.union([z.string(), z.null()]),
  }),
  issues: z.array(TaxIssueSchema),
  /** "Nhật ký hiệu chỉnh": the desk's audit rows on this shop's tax data. */
  log: z.array(TaxAuditEntrySchema),
});

export const TaxValidationRunSchema = z.object({
  quarter: z.string(),
  checkedVendorCount: z.number().int(),
  newIssueCount: z.number().int(),
  resolvedIssueCount: z.number().int(),
  openIssueCount: z.number().int(),
});

export class TaxReportPageResponseDto extends createZodDto(
  z.object({
    data: z.array(TaxReportRowSchema),
    meta: PageMetaSchema,
  }),
) {}

export class TaxReportSummaryResponseDto extends createZodDto(
  z.object({ data: TaxReportSchema }),
) {}

export class TaxVendorDetailResponseDto extends createZodDto(
  z.object({ data: TaxVendorDetailSchema }),
) {}

export class TaxIssuePageResponseDto extends createZodDto(
  z.object({ data: z.array(TaxIssueSchema), meta: PageMetaSchema }),
) {}

export class TaxIssueResponseDto extends createZodDto(z.object({ data: TaxIssueSchema })) {}

export class TaxValidationRunResponseDto extends createZodDto(
  z.object({ data: TaxValidationRunSchema }),
) {}

export type TaxReportRow = z.infer<typeof TaxReportRowSchema>;
export type TaxReport = z.infer<typeof TaxReportSchema>;
export type TaxIssue = z.infer<typeof TaxIssueSchema>;
export type TaxAuditEntry = z.infer<typeof TaxAuditEntrySchema>;
export type TaxVendorDetail = z.infer<typeof TaxVendorDetailSchema>;
export type TaxValidationRun = z.infer<typeof TaxValidationRunSchema>;
