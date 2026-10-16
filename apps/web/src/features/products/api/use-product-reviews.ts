import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { PRODUCT_ENDPOINTS } from '@/features/products/endpoints';
import type { ProductReviewsResponse, QueryProductReviewsFilters } from '@/features/products/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useProductReviews(
  slug: string | undefined,
  filters: QueryProductReviewsFilters = {},
): UseQueryResult<ProductReviewsResponse, ApiError> {
  const { rating, hasMedia, page = 1, limit = 10 } = filters;

  return useQuery<ProductReviewsResponse, ApiError>({
    queryKey: ['products', 'reviews', slug, rating, hasMedia, page, limit],
    queryFn: async () => {
      if (!slug) throw new Error('Slug is required');

      const params: Record<string, string | number | boolean | undefined> = {
        ['slug']: slug,
        ['page']: page,
        ['limit']: limit,
      };

      if (rating !== undefined) {
        params['rating'] = rating;
      }
      if (hasMedia !== undefined) {
        params['hasMedia'] = hasMedia;
      }

      const response = await apiClient.get(PRODUCT_ENDPOINTS.PRODUCT_REVIEWS, {
        params,
      });
      return response as unknown as ProductReviewsResponse;
    },
    enabled: Boolean(slug),
    staleTime: 60 * 1000,
  });
}
