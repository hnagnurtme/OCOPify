import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_DASHBOARD_ENDPOINTS } from '@/features/admin-dashboard/endpoints';
import type {
  DashboardAnalytics,
  DashboardPeriodRange,
  DashboardRevenueSeries,
  DashboardSummary,
  RawDashboardAnalytics,
} from '@/features/admin-dashboard/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminDashboardKeys } from './keys';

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

function isStar(value: number): value is 1 | 2 | 3 | 4 | 5 {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

function normalizeAnalytics(raw: RawDashboardAnalytics): DashboardAnalytics {
  return {
    ...raw,
    topProducts: raw.topProducts.map((item) => ({
      ...item,
      ocopStarRating:
        typeof item.ocopStarRating === 'number' && Number.isFinite(item.ocopStarRating)
          ? item.ocopStarRating
          : null,
    })),
    reviewsPulse: {
      ...raw.reviewsPulse,
      distribution: raw.reviewsPulse.distribution
        .filter((entry): entry is { stars: 1 | 2 | 3 | 4 | 5; count: number; shareBps: number } =>
          isStar(entry.stars),
        )
        .map((entry) => ({
          stars: entry.stars,
          count: entry.count,
          shareBps: entry.shareBps,
        })),
    },
  };
}

export function useDashboardAnalytics(
  range: DashboardPeriodRange,
): UseQueryResult<DashboardAnalytics, ApiError> {
  return useQuery<DashboardAnalytics, ApiError>({
    queryKey: adminDashboardKeys.analytics(range),
    queryFn: async () =>
      normalizeAnalytics(
        await apiClient.get(ADMIN_DASHBOARD_ENDPOINTS.ANALYTICS, {
          params: { from: range.from, to: range.to },
        }),
      ),
    placeholderData: keepPreviousData,
  });
}
