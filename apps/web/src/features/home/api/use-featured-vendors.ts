import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { VendorCardItem } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useFeaturedVendors(limit = 4): UseQueryResult<VendorCardItem[], ApiError> {
  return useQuery<VendorCardItem[], ApiError>({
    queryKey: ['vendors', 'featured', limit],
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(HOME_ENDPOINTS.VENDORS, {
        params: { isFeatured: true, limit },
      });
      return envelope.data;
    },
    staleTime: 5 * 60 * 1000,
  });
}
