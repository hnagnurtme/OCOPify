import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { CATALOG_ENDPOINTS } from '@/features/catalog/endpoints';
import type { CatalogFilterState, ProductCardPageResponseDto } from '@/features/catalog/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useCatalogProducts(
  filters: CatalogFilterState,
  limit = 12,
): UseQueryResult<ProductCardPageResponseDto, ApiError> {
  const queryParams: Record<string, string | number | undefined> = {
    page: filters.page,
    limit,
    sortBy: filters.sort,
    sortOrder: filters.order,
  };

  const trimmedQ = filters.q.trim();
  if (trimmedQ) {
    queryParams['search'] = trimmedQ;
  }

  if (filters.category) {
    queryParams['categorySlug'] = filters.category;
  }

  if (filters.region) {
    queryParams['regionCode'] = filters.region;
  }

  if (filters.provinces.length === 1) {
    queryParams['provinceCode'] = filters.provinces[0];
  }
  if (filters.provinces.length > 0) {
    queryParams['provinceCodes'] = filters.provinces.join(',');
  }

  if (filters.stars.length === 1) {
    queryParams['ocopStarRating'] = filters.stars[0];
  }
  if (filters.stars.length > 0) {
    queryParams['ocopStarRatings'] = filters.stars.join(',');
  }

  if (filters.minPrice !== undefined && filters.minPrice >= 0) {
    queryParams['minPriceMinor'] = filters.minPrice;
  }

  if (filters.maxPrice !== undefined && filters.maxPrice >= 0) {
    queryParams['maxPriceMinor'] = filters.maxPrice;
  }

  return useQuery<ProductCardPageResponseDto, ApiError>({
    queryKey: ['catalog', 'products', queryParams],
    queryFn: async () => {
      const response = await apiClient.getEnvelope(CATALOG_ENDPOINTS.PRODUCTS, {
        params: queryParams,
      });
      return response;
    },
    staleTime: 60 * 1000,
  });
}
