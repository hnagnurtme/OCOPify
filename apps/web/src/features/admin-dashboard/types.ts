import type { components, operations } from '@repo/api-contract';

/*
 * Every shape starts at the generated contract (rule 04): nothing on this
 * screen is nullable, so no key needs restating.
 */

export type DashboardSummary = components['schemas']['DashboardSummaryResponseDto']['data'];

export type DashboardTotals = DashboardSummary['current'];

export type DashboardRevenueSeries =
  components['schemas']['DashboardRevenueSeriesResponseDto']['data'];

export type DashboardRevenuePoint = DashboardRevenueSeries['points'][number];

export type VendorOperationsStats =
  components['schemas']['VendorOperationsStatsResponseDto']['data'];

export type VendorApplicationQueueStats =
  operations['AdminVendorApplicationsController_getQueueStats_v1']['responses'][200]['content']['application/json']['data'];

/** The half-open window `[from, to)` the API takes, as ISO instants. */
export interface DashboardPeriodRange {
  from: string;
  to: string;
}

/** The four counts the "cần xử lý" card is made of. `null` while unknown. */
export interface DashboardQueueCounts {
  pendingProducts: number | null;
  violatingVendors: number | null;
  violationAboveBps: number | null;
  awaitingApplications: number | null;
  overdueApplications: number | null;
  pendingCertifications: number | null;
}
