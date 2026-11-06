import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_DASHBOARD_ENDPOINTS } from '@/features/admin-dashboard/endpoints';
import type {
  DashboardPeriodRange,
  DashboardRevenueSeries,
  DashboardSummary,
} from '@/features/admin-dashboard/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminDashboardKeys } from './keys';

/**
 * The period's headline numbers and the same numbers of the period just
 * before it, which is where every "so với kỳ trước" chip comes from.
 * `keepPreviousData`: switching the period keeps the old figures on screen
 * until the new ones land instead of blanking the tiles.
 */
export function useDashboardSummary(
  range: DashboardPeriodRange,
): UseQueryResult<DashboardSummary, ApiError> {
  return useQuery<DashboardSummary, ApiError>({
    queryKey: adminDashboardKeys.summary(range),
    queryFn: async () =>
      apiClient.get(ADMIN_DASHBOARD_ENDPOINTS.SUMMARY, {
        params: { from: range.from, to: range.to },
      }),
    placeholderData: keepPreviousData,
  });
}

/** Daily buckets of the chart: delivered and cancelled sub-orders (DR-0042). */
export function useDashboardSeries(
  range: DashboardPeriodRange,
): UseQueryResult<DashboardRevenueSeries, ApiError> {
  return useQuery<DashboardRevenueSeries, ApiError>({
    queryKey: adminDashboardKeys.series(range),
    queryFn: async () =>
      apiClient.get(ADMIN_DASHBOARD_ENDPOINTS.REVENUE_SERIES, {
        params: { from: range.from, to: range.to, granularity: 'day' },
      }),
    placeholderData: keepPreviousData,
  });
}
