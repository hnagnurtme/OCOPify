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
  /**
   * Paid sub-orders that ended `CANCELLED`, whoever cancelled: a platform
   * statistic, not the shop penalty of `/admin/operations` (Q33).
   */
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

/* -------------------------------------------------------- vendor operations */

export const DisciplineThresholdsSchema = z.object({
  minSampleSize: z.number().int(),
  warningFromBps: z.number().int(),
  violationAboveBps: z.number().int(),
});

/** The shop's open suspension (`vendor_suspensions`, Q32); `null` when none. */
export const ActiveSuspensionSchema = z.object({
  id: z.string(),
  startsAt: z.string(),
  minLiftedAt: z.string(),
});

export const VendorOperationRowSchema = z.object({
  vendorId: z.string(),
  vendorName: z.string(),
  totalSubOrders: z.number().int(),
  /**
   * Paid sub-orders cancelled by the shop or by the confirmation SLA
   * (`cancel_initiator IN ('VENDOR', 'SYSTEM_SLA')`, Q33).
   */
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

export const DashboardAnalyticsFinancialsSchema = z.object({
  commissionMinor: z.number().int(),
  previousCommissionMinor: z.number().int(),
  currentAovMinor: z.number().int(),
  previousAovMinor: z.number().int(),
  escrowHoldingMinor: z.number().int(),
  escrowFrozenMinor: z.number().int(),
});

export const AdminCategorySliceSchema = z.object({
  categoryId: z.string(),
  categoryName: z.string(),
  gmvMinor: z.number().int(),
  gmvShareBps: z.number().int(),
  quantitySold: z.number().int(),
  orderCount: z.number().int(),
});

export const AdminOcopStarSliceSchema = z.object({
  starRating: z.number().int(),
  gmvMinor: z.number().int(),
  gmvShareBps: z.number().int(),
  quantitySold: z.number().int(),
});

export const AdminRegionalItemSchema = z.object({
  provinceId: z.string(),
  provinceCode: z.string(),
  provinceName: z.string(),
  regionName: z.string(),
  gmvMinor: z.number().int(),
  gmvShareBps: z.number().int(),
  vendorCount: z.number().int(),
  quantitySold: z.number().int(),
});

export const AdminPaymentMixItemSchema = z.object({
  method: z.enum(['VIETQR', 'VNPAY', 'MOMO', 'ZALOPAY', 'COD']),
  subOrderCount: z.number().int(),
  orderShareBps: z.number().int(),
  gmvMinor: z.number().int(),
  gmvShareBps: z.number().int(),
  cancelledCount: z.number().int(),
  cancellationRateBps: z.number().int(),
});

export const AdminConversionFunnelSchema = z.object({
  productViews: z.number().int(),
  productClicks: z.number().int(),
  paidSubOrders: z.number().int(),
  completedSubOrders: z.number().int(),
});

export const AdminTopProductItemSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  vendorId: z.string(),
  vendorName: z.string(),
  provinceName: z.string(),
  ocopStarRating: z.union([z.number().int(), z.null()]),
  quantitySold: z.number().int(),
  gmvMinor: z.number().int(),
  gmvShareBps: z.number().int(),
});

export const AdminTopVendorItemSchema = z.object({
  vendorId: z.string(),
  vendorName: z.string(),
  provinceName: z.string(),
  completedOrderCount: z.number().int(),
  gmvMinor: z.number().int(),
  commissionMinor: z.number().int(),
  gmvShareBps: z.number().int(),
});

export const AdminRatingBucketSchema = z.object({
  stars: z.number().int().min(1).max(5),
  count: z.number().int(),
  shareBps: z.number().int(),
});

export const AdminProductRatingItemSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  vendorName: z.string(),
  reviewCount: z.number().int(),
  averageRatingBps: z.number().int(),
});

export const AdminReviewsPulseSchema = z.object({
  totalReviews: z.number().int(),
  averageRatingBps: z.number().int(),
  mediaReviews: z.number().int(),
  mediaRateBps: z.number().int(),
  distribution: z.array(AdminRatingBucketSchema),
  topRatedProducts: z.array(AdminProductRatingItemSchema),
  lowRatedAlerts: z.array(AdminProductRatingItemSchema),
});

export const AdminCancelReasonItemSchema = z.object({
  initiator: z.enum(['BUYER', 'VENDOR', 'SYSTEM_SLA', 'SYSTEM_PAYMENT', 'ADMIN', 'UNKNOWN']),
  count: z.number().int(),
  shareBps: z.number().int(),
});

export const AdminDisputeReasonItemSchema = z.object({
  reasonCode: z.enum([
    'QUALITY_ISSUE',
    'DAMAGED',
    'WRONG_ITEM',
    'MISSING_ITEM',
    'NEAR_EXPIRY',
    'OTHER',
  ]),
  count: z.number().int(),
  claimedAmountMinor: z.number().int(),
  shareBps: z.number().int(),
});

export const DashboardAnalyticsSchema = z.object({
  currencyCode: z.string(),
  period: PeriodSchema,
  previousPeriod: PeriodSchema,
  financials: DashboardAnalyticsFinancialsSchema,
  categoryBreakdown: z.array(AdminCategorySliceSchema),
  ocopStarBreakdown: z.array(AdminOcopStarSliceSchema),
  regionalBreakdown: z.array(AdminRegionalItemSchema),
  paymentMix: z.array(AdminPaymentMixItemSchema),
  conversionFunnel: AdminConversionFunnelSchema,
  topProducts: z.array(AdminTopProductItemSchema),
  topVendors: z.array(AdminTopVendorItemSchema),
  reviewsPulse: AdminReviewsPulseSchema,
  lossBreakdown: z.object({
    byCancelInitiator: z.array(AdminCancelReasonItemSchema),
    byDisputeReason: z.array(AdminDisputeReasonItemSchema),
  }),
});

/* ------------------------------------------------------------ response DTOs */

export class DashboardAnalyticsResponseDto extends createZodDto(
  z.object({ data: DashboardAnalyticsSchema }),
) {}

export class DashboardSummaryResponseDto extends createZodDto(
  z.object({ data: DashboardSummarySchema }),
) {}

export class DashboardRevenueSeriesResponseDto extends createZodDto(
  z.object({ data: DashboardRevenueSeriesSchema }),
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
export type DashboardAnalytics = z.infer<typeof DashboardAnalyticsSchema>;
export type DashboardRevenueSeries = z.infer<typeof DashboardRevenueSeriesSchema>;
export type VendorOperationRow = z.infer<typeof VendorOperationRowSchema>;
export type VendorOperationsStats = z.infer<typeof VendorOperationsStatsSchema>;
export type CertificationExpiryRow = z.infer<typeof CertificationExpiryRowSchema>;
export type CertificationExpiryStats = z.infer<typeof CertificationExpiryStatsSchema>;
