import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  CERTIFICATION_KINDS,
  CERTIFICATION_VALIDITY_STATES,
  DISCIPLINE_LEVELS,
  REVENUE_SERIES_GRANULARITIES,
} from './admin-insights.constants.js';

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

const PeriodSchema = z.object({ from: z.string(), to: z.string() });

/* ---------------------------------------------------------------- dashboard */

/**
 * One period's six headline numbers. Money is `*Minor` (integer đồng), the
 * rate is basis points: no float crosses the contract (§3 "Quy ước chung").
 */
export const DashboardTotalsSchema = z.object({
  /**
   * Tentative definition (Q40, `TODO(admin-gmv-definition)`): the sum of
   * `sub_orders.payable_minor` of paid sub-orders in the period, minus
   * `CANCELLED` and `RETURNED`.
   */
  gmvMinor: z.number().int(),
  /** Paid sub-orders, cancelled ones included: the denominator of the rate. */
  paidSubOrderCount: z.number().int(),
  /** Paid sub-orders that ended `CANCELLED`, whoever cancelled. */
  cancelledSubOrderCount: z.number().int(),
  cancellationRateBps: z.number().int(),
  /** Sub-orders with at least one `SUCCEEDED` refund in the period. */
  refundedSubOrderCount: z.number().int(),
  /** Distinct shops with at least one revenue-bearing sub-order in the period. */
  activeVendorCount: z.number().int(),
});

export const DashboardSummarySchema = z.object({
  currencyCode: z.string(),
  period: PeriodSchema,
  /** Same length as `period`, ending where it starts. */
  previousPeriod: PeriodSchema,
  current: DashboardTotalsSchema,
  previous: DashboardTotalsSchema,
});

export const RevenueSeriesPointSchema = z.object({
  /** Start of the bucket as an ISO instant with the `+07:00` offset. */
  bucket: z.string(),
  /** Same GMV definition as the summary: cancelled and returned excluded. */
  gmvMinor: z.number().int(),
  /** Revenue-bearing sub-orders paid in the bucket. */
  subOrderCount: z.number().int(),
  /**
   * Sub-orders paid in the bucket that are now `DELIVERED` or `COMPLETED`
   * ("Giao hàng thành công", DR-0042). A cohort count, not a delivery-date one.
   */
  deliveredSubOrderCount: z.number().int(),
  /** Sub-orders paid in the bucket that are now `CANCELLED` ("Đơn hàng bị huỷ"). */
  cancelledSubOrderCount: z.number().int(),
});

export const DashboardRevenueSeriesSchema = z.object({
  currencyCode: z.string(),
  period: PeriodSchema,
  granularity: z.enum(REVENUE_SERIES_GRANULARITIES),
  timeZone: z.string(),
  /** Sparse: a bucket with no paid sub-order is absent, not zero. */
  points: z.array(RevenueSeriesPointSchema),
});

export const DashboardAccountingSchema = z.object({
  currencyCode: z.string(),
  period: PeriodSchema,
  /** `PLATFORM_COMMISSION` credited to `PLATFORM_REVENUE`. */
  commissionMinor: z.number().int(),
  /** `VOUCHER_SUBSIDY` booked to `PLATFORM_PROMOTION_EXPENSE`. */
  voucherSubsidyMinor: z.number().int(),
  /** Closing balance of `PLATFORM_ESCROW` at the end of the period. */
  escrowHoldingMinor: z.number().int(),
  /** `PAYOUT_OUT` debited from `VENDOR_PAYABLE`. */
  vendorPayoutMinor: z.number().int(),
  /** `REFUND_OUT` credited to `CUSTOMER_REFUND`. */
  refundMinor: z.number().int(),
});

/* -------------------------------------------------------- vendor operations */

export const DisciplineThresholdsSchema = z.object({
  minSampleSize: z.number().int(),
  warningFromBps: z.number().int(),
  violationAboveBps: z.number().int(),
});

/** Reserved for phase 4 (`vendor_suspensions`); always `null` until then. */
export const ActiveSuspensionSchema = z.object({
  id: z.string(),
  startsAt: z.string(),
  minLiftedAt: z.string(),
});

export const VendorOperationRowSchema = z.object({
  vendorId: z.string(),
  vendorName: z.string(),
  totalSubOrders: z.number().int(),
  /** `TODO(admin-cancel-attribution)`: every cancellation after payment. */
  cancelledSubOrders: z.number().int(),
  cancellationRateBps: z.number().int(),
  disciplineLevel: z.enum(DISCIPLINE_LEVELS),
  operationalStatus: z.enum(['ONBOARDING', 'READY_FOR_SALE', 'OFFLINE']),
  isActive: z.boolean(),
  activeSuspension: z.union([ActiveSuspensionSchema, z.null()]),
});

export const VendorOperationsPageMetaSchema = PageMetaSchema.extend({
  windowDays: z.number().int(),
  window: PeriodSchema,
  thresholds: DisciplineThresholdsSchema,
});

export const VendorOperationsStatsSchema = z.object({
  windowDays: z.number().int(),
  window: PeriodSchema,
  thresholds: DisciplineThresholdsSchema,
  total: z.number().int(),
  counts: z.object({
    NORMAL: z.number().int(),
    WARNING: z.number().int(),
    VIOLATION: z.number().int(),
    INSUFFICIENT_DATA: z.number().int(),
  }),
});

/* ------------------------------------------------------ certification expiry */

export const CertificationExpiryRowSchema = z.object({
  id: z.string(),
  kind: z.enum(CERTIFICATION_KINDS),
  certificateNumber: z.string(),
  issuingAuthority: z.string(),
  expiresAt: z.string(),
  /** Whole days, rounded up; zero or negative once expired. */
  daysRemaining: z.number().int(),
  validityState: z.enum(CERTIFICATION_VALIDITY_STATES),
  vendor: z.object({ id: z.string(), name: z.string() }),
  product: z.union([
    z.object({ id: z.string(), name: z.string(), starRating: z.number().int() }),
    z.null(),
  ]),
  /**
   * Published products that fell off the storefront because of this
   * certificate, by the same predicate as `catalog_product_is_public`. Always
   * 0 for `VENDOR_FACILITY`: that function does not read facility papers.
   */
  hiddenProductCount: z.number().int(),
});

export const CertificationExpiryStatsSchema = z.object({
  expiredCount: z.number().int(),
  /** Cumulative: not yet expired and expiring within 30 days. */
  expiringWithin30Days: z.number().int(),
  expiringWithin60Days: z.number().int(),
  expiringWithin90Days: z.number().int(),
  hiddenProductCount: z.number().int(),
});

/* ------------------------------------------------------------ response DTOs */

export class DashboardSummaryResponseDto extends createZodDto(
  z.object({ data: DashboardSummarySchema }),
) {}

export class DashboardRevenueSeriesResponseDto extends createZodDto(
  z.object({ data: DashboardRevenueSeriesSchema }),
) {}

export class DashboardAccountingResponseDto extends createZodDto(
  z.object({ data: DashboardAccountingSchema }),
) {}

export class VendorOperationsPageResponseDto extends createZodDto(
  z.object({ data: z.array(VendorOperationRowSchema), meta: VendorOperationsPageMetaSchema }),
) {}

export class VendorOperationsStatsResponseDto extends createZodDto(
  z.object({ data: VendorOperationsStatsSchema }),
) {}

export class CertificationExpiryPageResponseDto extends createZodDto(
  z.object({ data: z.array(CertificationExpiryRowSchema), meta: PageMetaSchema }),
) {}

export class CertificationExpiryStatsResponseDto extends createZodDto(
  z.object({ data: CertificationExpiryStatsSchema }),
) {}

export type DashboardTotals = z.infer<typeof DashboardTotalsSchema>;
export type DashboardSummary = z.infer<typeof DashboardSummarySchema>;
export type DashboardRevenueSeries = z.infer<typeof DashboardRevenueSeriesSchema>;
export type DashboardAccounting = z.infer<typeof DashboardAccountingSchema>;
export type VendorOperationRow = z.infer<typeof VendorOperationRowSchema>;
export type VendorOperationsStats = z.infer<typeof VendorOperationsStatsSchema>;
export type CertificationExpiryRow = z.infer<typeof CertificationExpiryRowSchema>;
export type CertificationExpiryStats = z.infer<typeof CertificationExpiryStatsSchema>;
