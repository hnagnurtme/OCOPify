import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { StoriesPageMeta, StoryCardItem, StoryDetailItem } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export interface StoriesPageData {
  items: StoryCardItem[];
  meta: StoriesPageMeta;
}

export function useStoriesPage(page: number, limit = 9): UseQueryResult<StoriesPageData, ApiError> {
  return useQuery<StoriesPageData, ApiError>({
    queryKey: ['stories', 'page', page, limit],
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(HOME_ENDPOINTS.STORIES, {
        params: { page, limit },
      });
      return { items: envelope.data, meta: envelope.meta };
    },
    staleTime: 10 * 60 * 1000,
  });
}

export function useStoryDetail(
  slug: string | undefined,
): UseQueryResult<StoryDetailItem, ApiError> {
  return useQuery<StoryDetailItem, ApiError>({
    queryKey: ['stories', 'detail', slug],
    queryFn: async () => {
      if (!slug) throw new Error('Story slug is required');
      const raw = await apiClient.get(HOME_ENDPOINTS.STORY_DETAIL, { params: { slug } });
      return raw;
    },
    enabled: Boolean(slug),
    staleTime: 10 * 60 * 1000,
  });
}
