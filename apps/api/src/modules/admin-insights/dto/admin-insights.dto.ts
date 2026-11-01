import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  CERTIFICATION_KINDS,
  CERTIFICATION_STATE_FILTERS,
  DEFAULT_CERTIFICATION_WITHIN_DAYS,
  DEFAULT_WINDOW_DAYS,
  DISCIPLINE_LEVELS,
  MAX_CERTIFICATION_WITHIN_DAYS,
  MAX_WINDOW_DAYS,
  REVENUE_SERIES_GRANULARITIES,
} from '@/modules/admin-insights/admin-insights.constants.js';

/**
 * Read-only query surface of the platform-admin dashboards. No write DTO
 * exists in this module on purpose (`plan/09-platform-admin.md` §5).
 *
 * `from`/`to` are full ISO instants: the client turns "this month" into a
 * window in `Asia/Ho_Chi_Minh` and the API only knows instants (§3.1).
 */
const periodFields = {
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
};

const pageFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const searchField = z.string().trim().min(1).max(100).optional();

const windowDaysField = z.coerce
  .number()
  .int()
  .min(1)
  .max(MAX_WINDOW_DAYS)
  .default(DEFAULT_WINDOW_DAYS);

export const QueryDashboardSummarySchema = z.object(periodFields).strict();
export class QueryDashboardSummaryDto extends createZodDto(QueryDashboardSummarySchema) {}

export const QueryDashboardRevenueSeriesSchema = z
  .object({
    ...periodFields,
    granularity: z.enum(REVENUE_SERIES_GRANULARITIES).default('day'),
  })
  .strict();
export class QueryDashboardRevenueSeriesDto extends createZodDto(
  QueryDashboardRevenueSeriesSchema,
) {}

export const QueryDashboardAccountingSchema = z.object(periodFields).strict();
export class QueryDashboardAccountingDto extends createZodDto(QueryDashboardAccountingSchema) {}

export const QueryVendorOperationsSchema = z
  .object({
    windowDays: windowDaysField,
    level: z.enum(DISCIPLINE_LEVELS).optional(),
    q: searchField,
    ...pageFields,
  })
  .strict();
export class QueryVendorOperationsDto extends createZodDto(QueryVendorOperationsSchema) {}

export const QueryVendorOperationsStatsSchema = z.object({ windowDays: windowDaysField }).strict();
export class QueryVendorOperationsStatsDto extends createZodDto(QueryVendorOperationsStatsSchema) {}

export const QueryCertificationExpiriesSchema = z
  .object({
    kind: z.enum(CERTIFICATION_KINDS).optional(),
    state: z.enum(CERTIFICATION_STATE_FILTERS).optional(),
    withinDays: z.coerce
      .number()
      .int()
      .min(1)
      .max(MAX_CERTIFICATION_WITHIN_DAYS)
      .default(DEFAULT_CERTIFICATION_WITHIN_DAYS),
    q: searchField,
    ...pageFields,
  })
  .strict();
export class QueryCertificationExpiriesDto extends createZodDto(QueryCertificationExpiriesSchema) {}
