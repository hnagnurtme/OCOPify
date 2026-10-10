import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { StoryCardItem } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useFeaturedStories(limit = 3): UseQueryResult<StoryCardItem[], ApiError> {
  return useQuery<StoryCardItem[], ApiError>({
    queryKey: ['stories', 'featured', limit],
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(HOME_ENDPOINTS.STORIES, {
        params: { isFeatured: true, limit },
      });
      return envelope.data;
    },
    staleTime: 10 * 60 * 1000,
  });
}
