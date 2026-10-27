import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { CATALOG_ENDPOINTS } from '@/features/catalog/endpoints';
import { apiClient, type ApiError } from '@/lib/http/client';

export interface TrendingSearchItem {
  rank: number;
  keyword: string;
  growth?: string | undefined;
}

export interface RegionItem {
  id?: string | undefined;
  code: string;
  name: string;
  slug: string;
  sortOrder?: number | undefined;
}

export interface ProvinceItem {
  id: string;
  code: string;
  name: string;
  regionCode: string;
}

export function useTrendingSearches(): UseQueryResult<TrendingSearchItem[], ApiError> {
  return useQuery<TrendingSearchItem[], ApiError>({
    queryKey: ['catalog', 'trending-searches'],
    queryFn: async () => {
      const data = await apiClient.get(CATALOG_ENDPOINTS.TRENDING_SEARCHES);
      return data;
    },
    staleTime: 10 * 60 * 1000,
  });
}

export function useCatalogRegions(): UseQueryResult<RegionItem[], ApiError> {
  return useQuery<RegionItem[], ApiError>({
    queryKey: ['catalog', 'regions'],
    queryFn: async () => {
      const data = await apiClient.get(CATALOG_ENDPOINTS.REGIONS);
      return data;
    },
    staleTime: 60 * 60 * 1000,
  });
}

export function useCatalogProvinces(regionCode?: string): UseQueryResult<ProvinceItem[], ApiError> {
  return useQuery<ProvinceItem[], ApiError>({
    queryKey: ['catalog', 'provinces', regionCode],
    queryFn: async () => {
      const options = regionCode ? { params: { regionCode } } : undefined;
      const data = await apiClient.get(CATALOG_ENDPOINTS.PROVINCES, options);
      return data;
    },
    staleTime: 60 * 60 * 1000,
  });
}
