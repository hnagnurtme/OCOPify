import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * The read-only query surface of "Doanh số & Đối soát".
 *
 * No write DTO exists in this module on purpose: `vendor_ledger_entries` lets
 * the `vendor` access mode read but never write (migration `0026`, policy
 * `vendor_ledger_entries_access_policy`), so an endpoint that accepted a body
 * here would be refused by the database anyway
 * (`plan/08-vendor-orders-finance-dashboard.md` §4.2).
 *
 * `vendorId` is absent from every schema below and must stay absent: the shop
 * is read from the JWT through `@CurrentUser()` (rule 06 §B2).
 */

export const REVENUE_SERIES_GRANULARITIES = ['day', 'week', 'month'] as const;
export type RevenueSeriesGranularity = (typeof REVENUE_SERIES_GRANULARITIES)[number];

export const VENDOR_LEDGER_ENTRY_TYPES = [
  'SALE',
  'COMMISSION',
  'SHIPPING_DEBT_WEIGHT',
  'SHIPPING_DEBT_RETURN',
  'REFUND',
  'PAYOUT',
] as const;

/**
 * An optional half-open window. Both ends are full ISO timestamps rather than
 * plain dates so the client decides the time zone the period starts in — a
 * date alone would silently mean UTC midnight for a shop working in `+07:00`.
 */
const periodFields = {
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
};

const pageFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const QueryFinanceSummarySchema = z.object(periodFields).strict();
export class QueryFinanceSummaryDto extends createZodDto(QueryFinanceSummarySchema) {}

export const QueryRevenueSeriesSchema = z
  .object({
    ...periodFields,
    granularity: z.enum(REVENUE_SERIES_GRANULARITIES).default('day'),
  })
  .strict();
export class QueryRevenueSeriesDto extends createZodDto(QueryRevenueSeriesSchema) {}

export const QueryPayoutsSchema = z.object({ ...pageFields, ...periodFields }).strict();
export class QueryPayoutsDto extends createZodDto(QueryPayoutsSchema) {}

export const QueryLedgerSchema = z
  .object({
    ...pageFields,
    ...periodFields,
    entryType: z.enum(VENDOR_LEDGER_ENTRY_TYPES).optional(),
  })
  .strict();
export class QueryLedgerDto extends createZodDto(QueryLedgerSchema) {}
