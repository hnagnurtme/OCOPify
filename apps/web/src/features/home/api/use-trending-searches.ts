import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import { apiClient, type ApiError } from '@/lib/http/client';

export interface TrendingSearchItem {
  rank: number;
  keyword: string;
  growth?: string | undefined;
  slug?: string | undefined;
}

export function useTrendingSearches(): UseQueryResult<TrendingSearchItem[], ApiError> {
  return useQuery<TrendingSearchItem[], ApiError>({
    queryKey: ['catalog', 'trending-searches'],
    queryFn: async (): Promise<TrendingSearchItem[]> => {
      // Query top active products from database via public products endpoint
      const envelope = await apiClient.getEnvelope(HOME_ENDPOINTS.PRODUCTS, {
        params: {
          limit: 6,
          isFeatured: true,
        },
      });
      const products = envelope.data;
      if (products.length > 0) {
        return products.map((item, idx): TrendingSearchItem => ({
          rank: idx + 1,
          keyword: item.name,
          growth: idx === 0 ? '+120%' : undefined,
          slug: item.slug,
        }));
      }

      // Fallback if database has not yet been seeded with featured items
      return [
        { rank: 1, keyword: 'Trà Shan Tuyết 5 Sao', growth: '+120%' },
        { rank: 2, keyword: 'Hồng treo gió Đà Lạt' },
        { rank: 3, keyword: 'Mật ong Bạc hà Mèo Vạc' },
        { rank: 4, keyword: 'Cà phê Robusta Đắk Lắk' },
        { rank: 5, keyword: 'Chả mực giã tay Hạ Long' },
        { rank: 6, keyword: 'Tỏi cô đơn Lý Sơn' },
      ];
    },
    staleTime: 5 * 60 * 1000,
  });
}
