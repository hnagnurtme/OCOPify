import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_DASHBOARD_ENDPOINTS } from '@/features/vendor-dashboard/endpoints';
import { toVendorInsightsOverview } from '@/features/vendor-dashboard/normalize';
import type { VendorPeriodRange } from '@/features/vendor-dashboard/period';
import type { VendorInsightsOverview } from '@/features/vendor-dashboard/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export const vendorDashboardKeys = {
  all: ['vendor-dashboard'] as const,
  insights: (period: Partial<VendorPeriodRange>, vendorId?: string) =>
    [...vendorDashboardKeys.all, 'insights', vendorId ?? 'self', period] as const,
} as const;

function toPeriodQuery(period: Partial<VendorPeriodRange>): Record<string, string> {
  return {
    ...(period.from === undefined ? {} : { from: period.from }),
    ...(period.to === undefined ? {} : { to: period.to }),
  };
}

export function useVendorInsightsOverview(
  period: Partial<VendorPeriodRange>,
  vendorId?: string,
): UseQueryResult<VendorInsightsOverview, ApiError> {
  return useQuery<VendorInsightsOverview, ApiError>({
    queryKey: vendorDashboardKeys.insights(period, vendorId),
    queryFn: async () => {
      const raw =
        vendorId === undefined
          ? await apiClient.get(VENDOR_DASHBOARD_ENDPOINTS.INSIGHTS_OVERVIEW, {
              params: toPeriodQuery(period),
            })
          : await apiClient.get(VENDOR_DASHBOARD_ENDPOINTS.ADMIN_INSIGHTS_OVERVIEW, {
              params: { ...toPeriodQuery(period), vendorId },
            });
      return toVendorInsightsOverview(raw);
    },
    placeholderData: keepPreviousData,
  });
}
