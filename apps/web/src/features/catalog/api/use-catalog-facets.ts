import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { buildCatalogFilterParams } from '@/features/catalog/api/use-catalog-products';
import { CATALOG_ENDPOINTS } from '@/features/catalog/endpoints';
import type { CatalogFilterState, ProductFacetsDto } from '@/features/catalog/types';
import { apiClient, type ApiError } from '@/lib/http/client';

/** Product counts per OCOP star rating and per province for the filter sidebar. */
export function useCatalogFacets(
  filters: CatalogFilterState,
): UseQueryResult<ProductFacetsDto, ApiError> {
  const params = buildCatalogFilterParams(filters);

  return useQuery<ProductFacetsDto, ApiError>({
    queryKey: ['catalog', 'facets', params],
    queryFn: async () => {
      const data = await apiClient.get(CATALOG_ENDPOINTS.PRODUCT_FACETS, { params });
      return data;
    },
    staleTime: 60 * 1000,
  });
}
