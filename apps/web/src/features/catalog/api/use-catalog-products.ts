import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { CATALOG_ENDPOINTS } from '@/features/catalog/endpoints';
import type { CatalogFilterState, ProductCardPageResponseDto } from '@/features/catalog/types';
import { apiClient, type ApiError } from '@/lib/http/client';

/**
 * The filter part of a catalog query: what the product listing and the facet
 * counts share. Paging and sorting stay out so facets are not refetched on
 * every page turn.
 */
export function buildCatalogFilterParams(
  filters: CatalogFilterState,
): Record<string, string | number | undefined> {
  const params: Record<string, string | number | undefined> = {};

  const trimmedQ = filters.q.trim();
  if (trimmedQ) {
    params['search'] = trimmedQ;
  }

  if (filters.category) {
    params['categorySlug'] = filters.category;
  }

  if (filters.region) {
    params['regionCode'] = filters.region;
  }

  if (filters.provinces.length > 0) {
    params['provinceCodes'] = filters.provinces.join(',');
  }

  if (filters.stars.length > 0) {
    params['ocopStarRatings'] = filters.stars.join(',');
  }

  if (filters.minPrice !== undefined && filters.minPrice >= 0) {
    params['minPriceMinor'] = filters.minPrice;
  }

  if (filters.maxPrice !== undefined && filters.maxPrice >= 0) {
    params['maxPriceMinor'] = filters.maxPrice;
  }

  return params;
}

export function useCatalogProducts(
  filters: CatalogFilterState,
  limit = 12,
): UseQueryResult<ProductCardPageResponseDto, ApiError> {
  const queryParams: Record<string, string | number | undefined> = {
    page: filters.page,
    limit,
    sortBy: filters.sort,
    sortOrder: filters.order,
    ...buildCatalogFilterParams(filters),
  };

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
