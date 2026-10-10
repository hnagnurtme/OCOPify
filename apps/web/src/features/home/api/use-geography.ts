import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { ProvinceSummaryItem, RegionSummaryItem } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useRegions(): UseQueryResult<RegionSummaryItem[], ApiError> {
  return useQuery<RegionSummaryItem[], ApiError>({
    queryKey: ['regions'],
    queryFn: async () => {
      const data = await apiClient.get(HOME_ENDPOINTS.REGIONS);
      return data;
    },
    staleTime: 60 * 60 * 1000,
  });
}

export function useProvinces(regionCode?: string): UseQueryResult<ProvinceSummaryItem[], ApiError> {
  return useQuery<ProvinceSummaryItem[], ApiError>({
    queryKey: ['provinces', regionCode],
    queryFn: async () => {
      const options = regionCode ? { params: { regionCode } } : undefined;
      const data = await apiClient.get(HOME_ENDPOINTS.PROVINCES, options);
      return data;
    },
    staleTime: 60 * 60 * 1000,
  });
}
