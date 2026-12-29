/**
 * Constants of the platform-admin read surface (`plan/09-platform-admin.md`
 * §3.1, §3.3, §3.7).
 *
 * The discipline thresholds live here, and are returned inside the responses
 * that use them, so the frontend never restates a number (§3.3). The spec calls
 * them "configurable"; this wave ships no configuration screen (Q33).
 */

/** Every bucket boundary and "this month" is read in this zone, not in UTC. */
export const ADMIN_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Vietnam has no daylight saving, so one literal offset is exact. */
export const ADMIN_UTC_OFFSET = '+07:00';

export const CURRENCY_CODE = 'VND';

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The dashboard window when `from`/`to` are absent. */
export const DEFAULT_PERIOD_DAYS = 30;

/** A longer window would make the `day` series return thousands of buckets. */
export const MAX_PERIOD_DAYS = 366;

export const DISCIPLINE_LEVELS = ['NORMAL', 'WARNING', 'VIOLATION', 'INSUFFICIENT_DATA'] as const;
export type DisciplineLevel = (typeof DISCIPLINE_LEVELS)[number];

/** Lower sorts first: worst shops on top, a tiny sample never outranks a real violation. */
export const DISCIPLINE_LEVEL_SEVERITY: Record<DisciplineLevel, number> = {
  VIOLATION: 0,
  WARNING: 1,
  NORMAL: 2,
  INSUFFICIENT_DATA: 3,
};

/**
 * Spec §8.3: sanctions apply only from 10 paid sub-orders. Below 5% is
 * `NORMAL`, 5% to 10% inclusive is `WARNING`, above 10% is `VIOLATION`.
 */
export const DISCIPLINE_THRESHOLDS = {
  minSampleSize: 10,
  warningFromBps: 500,
  violationAboveBps: 1000,
} as const;

/**
 * Q33 (chốt 2026-11-01): the discipline rate of `/admin/operations` counts only
 * cancellations the shop is answerable for — it refused or cancelled the
 * sub-order itself (`VENDOR`), or let the confirmation deadline lapse
 * (`SYSTEM_SLA`). A buyer's request the shop approved (`BUYER`), an unpaid
 * order expiring (`SYSTEM_PAYMENT`) and a platform decision (`ADMIN`) are not
 * held against it. The dashboard's platform-wide counts are statistics, not
 * a penalty, and keep counting every cancellation.
 */
export const SHOP_ATTRIBUTABLE_CANCEL_INITIATORS = ['VENDOR', 'SYSTEM_SLA'] as const;

export const DEFAULT_WINDOW_DAYS = 30;
export const MAX_WINDOW_DAYS = 90;

/**
 * Restated from `CERTIFICATION_EXPIRY_WARNING_MS` of `modules/vendors`
 * (DR-0025 Q28): the 30-day band a shop sees. The admin watches 90 days, but
 * `EXPIRING_SOON` keeps meaning "within 30" so both screens agree on the word
 * (Q41).
 */
export const CERTIFICATION_EXPIRING_SOON_DAYS = 30;

/** The cumulative bands of the KPI strip on the certification page. */
export const CERTIFICATION_EXPIRY_BANDS_DAYS = [30, 60, 90] as const;

export const DEFAULT_CERTIFICATION_WITHIN_DAYS = 90;
export const MAX_CERTIFICATION_WITHIN_DAYS = 365;

export const CERTIFICATION_KINDS = ['PRODUCT_OCOP', 'VENDOR_FACILITY'] as const;
export type CertificationKind = (typeof CERTIFICATION_KINDS)[number];

/**
 * `EXPIRING` lapses inside the window, `VALID` after it, `ALL` ignores the
 * window. Leaving the filter out means expired plus expiring.
 */
export const CERTIFICATION_STATE_FILTERS = ['EXPIRED', 'EXPIRING', 'VALID', 'ALL'] as const;
export type CertificationStateFilter = (typeof CERTIFICATION_STATE_FILTERS)[number];

export const CERTIFICATION_VALIDITY_STATES = ['VALID', 'EXPIRING_SOON', 'EXPIRED'] as const;
export type CertificationValidityState = (typeof CERTIFICATION_VALIDITY_STATES)[number];

export const REVENUE_SERIES_GRANULARITIES = ['day', 'week', 'month'] as const;
export type RevenueSeriesGranularity = (typeof REVENUE_SERIES_GRANULARITIES)[number];
