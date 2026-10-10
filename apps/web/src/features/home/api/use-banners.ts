import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { BannerItem } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useBanners(
  placement: 'HOME_HERO' = 'HOME_HERO',
): UseQueryResult<BannerItem[], ApiError> {
  return useQuery<BannerItem[], ApiError>({
    queryKey: ['banners', placement],
    queryFn: async () => {
      const data = await apiClient.get(HOME_ENDPOINTS.BANNERS, {
        params: { placement },
      });
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });
}
