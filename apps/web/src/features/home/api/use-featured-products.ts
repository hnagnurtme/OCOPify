import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { ProductCardItem } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export interface FeaturedProductsFilters {
  ocopStarRating?: number | undefined;
  regionCode?: string | undefined;
  limit?: number | undefined;
}

export function useFeaturedProducts(
  filters: FeaturedProductsFilters = {},
): UseQueryResult<ProductCardItem[], ApiError> {
  const { ocopStarRating, regionCode, limit = 8 } = filters;

  return useQuery<ProductCardItem[], ApiError>({
    queryKey: ['products', 'featured', ocopStarRating, regionCode, limit],
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(HOME_ENDPOINTS.PRODUCTS, {
        params: {
          isFeatured: true,
          limit,
          ...(ocopStarRating ? { ocopStarRating } : {}),
          ...(regionCode ? { regionCode } : {}),
        },
      });
      return envelope.data;
    },
    staleTime: 5 * 60 * 1000,
  });
}
