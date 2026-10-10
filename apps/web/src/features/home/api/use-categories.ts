import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { CategorySummaryItem } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useCategories(): UseQueryResult<CategorySummaryItem[], ApiError> {
  return useQuery<CategorySummaryItem[], ApiError>({
    queryKey: ['categories'],
    queryFn: async () => {
      const data = await apiClient.get(HOME_ENDPOINTS.CATEGORIES);
      return data;
    },
    staleTime: 10 * 60 * 1000,
  });
}
