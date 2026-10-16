import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ProductCardItem } from '@/features/home';
import { VENDOR_ENDPOINTS } from '@/features/vendors/endpoints';
import { apiClient, type ApiError } from '@/lib/http/client';

export interface UseVendorProductsParams {
  slug: string | undefined;
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  categorySlug?: string | undefined;
  minPriceMinor?: number | undefined;
  maxPriceMinor?: number | undefined;
  isFeatured?: boolean | undefined;
  sortBy?: 'publishedAt' | 'price' | 'featuredOrder' | undefined;
  sortOrder?: 'asc' | 'desc' | undefined;
}

export interface VendorProductsResult {
  items: ProductCardItem[];
  total: number;
  totalPages: number;
  page: number;
  limit: number;
}

export function useVendorProducts(
  params: UseVendorProductsParams,
): UseQueryResult<VendorProductsResult, ApiError> {
  const {
    slug,
    page = 1,
    limit = 12,
    search,
    categorySlug,
    minPriceMinor,
    maxPriceMinor,
    isFeatured,
    sortBy = 'publishedAt',
    sortOrder = 'desc',
  } = params;

  return useQuery<VendorProductsResult, ApiError>({
    queryKey: [
      'vendors',
      'products',
      slug,
      page,
      limit,
      search,
      categorySlug,
      minPriceMinor,
      maxPriceMinor,
      isFeatured,
      sortBy,
      sortOrder,
    ],
    queryFn: async () => {
      if (!slug) throw new Error('Vendor slug is required');

      const queryParams: Record<string, string | number | boolean | undefined> = {
        ['slug']: slug,
        ['page']: page,
        ['limit']: limit,
        ['sortBy']: sortBy,
        ['sortOrder']: sortOrder,
      };

      if (search) queryParams['search'] = search;
      if (categorySlug) queryParams['categorySlug'] = categorySlug;
      if (minPriceMinor !== undefined) queryParams['minPriceMinor'] = minPriceMinor;
      if (maxPriceMinor !== undefined) queryParams['maxPriceMinor'] = maxPriceMinor;
      if (isFeatured !== undefined) queryParams['isFeatured'] = isFeatured ? 'true' : 'false';

      const envelope = await apiClient.getEnvelope(VENDOR_ENDPOINTS.VENDOR_PRODUCTS, {
        params: queryParams,
      });

      return {
        items: envelope.data,
        total: envelope.meta.total,
        totalPages: envelope.meta.totalPages,
        page: envelope.meta.page,
        limit: envelope.meta.limit,
      };
    },
    enabled: Boolean(slug),
    staleTime: 3 * 60 * 1000,
  });
}
