import {
  useInfiniteQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
} from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { ProductRecommendationsResponse } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export interface RecommendationsPageParam {
  page: number;
  recommendationId?: string | undefined;
}

export function useInfiniteRecommendations(
  limit = 8,
): UseInfiniteQueryResult<
  InfiniteData<ProductRecommendationsResponse, RecommendationsPageParam>,
  ApiError
> {
  return useInfiniteQuery<
    ProductRecommendationsResponse,
    ApiError,
    InfiniteData<ProductRecommendationsResponse, RecommendationsPageParam>,
    ['recommendations', number],
    RecommendationsPageParam
  >({
    queryKey: ['recommendations', limit],
    initialPageParam: { page: 1 },
    queryFn: async ({ pageParam }) => {
      const envelope = await apiClient.getEnvelope(HOME_ENDPOINTS.RECOMMENDATIONS_PRODUCTS, {
        params: {
          page: pageParam.page,
          limit,
          ...(pageParam.recommendationId ? { recommendationId: pageParam.recommendationId } : {}),
        },
      });
      return envelope;
    },
    getNextPageParam: (lastPage) => {
      const meta = lastPage.meta;
      if (meta.page < meta.totalPages && meta.recommendationId) {
        return {
          page: meta.page + 1,
          recommendationId: meta.recommendationId,
        };
      }
      return undefined;
    },
    staleTime: 2 * 60 * 1000,
  });
}
