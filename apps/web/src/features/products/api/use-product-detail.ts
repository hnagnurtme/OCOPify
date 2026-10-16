import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { PRODUCT_ENDPOINTS } from '@/features/products/endpoints';
import type { ProductDetailItem } from '@/features/products/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useProductDetail(
  slug: string | undefined,
): UseQueryResult<ProductDetailItem, ApiError> {
  return useQuery<ProductDetailItem, ApiError>({
    queryKey: ['products', 'detail', slug],
    queryFn: async () => {
      if (!slug) {
        throw new Error('Slug is required');
      }
      const data = await apiClient.get(PRODUCT_ENDPOINTS.PRODUCT_DETAIL, {
        params: { slug },
      });
      return data as unknown as ProductDetailItem;
    },
    enabled: Boolean(slug),
    staleTime: 5 * 60 * 1000,
  });
}
