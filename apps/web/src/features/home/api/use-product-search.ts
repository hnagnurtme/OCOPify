import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { ProductCardItem } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useProductSearch(
  searchTerm: string,
  limit = 6,
): UseQueryResult<ProductCardItem[], ApiError> {
  const trimmed = searchTerm.trim();

  return useQuery<ProductCardItem[], ApiError>({
    queryKey: ['products', 'search', trimmed, limit],
    queryFn: async () => {
      if (!trimmed) return [];
      const envelope = await apiClient.getEnvelope(HOME_ENDPOINTS.PRODUCTS, {
        params: {
          search: trimmed,
          limit,
        },
      });
      return envelope.data;
    },
    enabled: trimmed.length >= 1,
    staleTime: 60 * 1000,
  });
}
