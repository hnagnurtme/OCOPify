import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { ProvinceMapStatsData } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useProvinceMapStats(): UseQueryResult<ProvinceMapStatsData, ApiError> {
  return useQuery<ProvinceMapStatsData, ApiError>({
    queryKey: ['provinces', 'map-stats'],
    queryFn: async () => {
      const data = await apiClient.get(HOME_ENDPOINTS.PROVINCES_MAP_STATS);
      return data;
    },
    staleTime: 15 * 60 * 1000,
  });
}
