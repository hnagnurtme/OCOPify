import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  QUARTER_PATTERN,
  TAX_EXPORT_FORMATS,
  TAX_ISSUE_STATUSES,
  TAX_VALIDATION_FIELDS,
} from '@/modules/admin-finance/admin-finance.constants.js';

/* Step 4e — "Kê khai thuế" (287:11690, 312:17781, 312:18046) and 504:51341. */

const quarterField = z.string().regex(QUARTER_PATTERN, 'Quý phải có dạng YYYY-Qn');

export const QueryTaxReportSchema = z
  .object({
    quarter: quarterField,
    q: z.string().trim().min(1).max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export class QueryTaxReportDto extends createZodDto(QueryTaxReportSchema) {}

export const QueryTaxQuarterSchema = z.object({ quarter: quarterField }).strict();
export class QueryTaxQuarterDto extends createZodDto(QueryTaxQuarterSchema) {}

export const QueryTaxIssuesSchema = z
  .object({
    quarter: quarterField,
    status: z.enum(TAX_ISSUE_STATUSES).optional(),
    field: z.enum(TAX_VALIDATION_FIELDS).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export class QueryTaxIssuesDto extends createZodDto(QueryTaxIssuesSchema) {}

export const RunTaxValidationSchema = z.object({ quarter: quarterField }).strict();
export class RunTaxValidationDto extends createZodDto(RunTaxValidationSchema) {}

/** `IGNORED` needs a note (`ck_tax_validation_issues_ignore_note`). */
export const ResolveTaxIssueSchema = z
  .object({
    status: z.enum(['RESOLVED', 'IGNORED']),
    note: z.string().trim().min(5).max(500).optional(),
  })
  .strict()
  .refine((value) => value.status !== 'IGNORED' || value.note !== undefined, {
    message: 'Bỏ qua cần ghi chú lý do',
    path: ['note'],
  });
export class ResolveTaxIssueDto extends createZodDto(ResolveTaxIssueSchema) {}

/** Q54: only `EXCEL`. TODO(tax-xml-format). */
export const CreateTaxExportSchema = z
  .object({
    quarter: quarterField,
    format: z.enum(TAX_EXPORT_FORMATS).default('EXCEL'),
  })
  .strict();
export class CreateTaxExportDto extends createZodDto(CreateTaxExportSchema) {}
