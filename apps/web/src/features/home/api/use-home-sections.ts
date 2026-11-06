import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { HOME_ENDPOINTS } from '@/features/home/endpoints';
import type { HomeSectionFlashSale, HomeSectionItem } from '@/features/home/types';
import { apiClient, type ApiError } from '@/lib/http/client';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * The contract types `flashSale` as `unknown` (a nullable object); the server
 * sends either `null` or `{ campaign, items }`. Anything else is treated as
 * "no flash sale", so the block disappears rather than crashing the page.
 */
function toFlashSale(value: unknown): HomeSectionFlashSale | null {
  if (!isRecord(value) || !isRecord(value['campaign']) || !Array.isArray(value['items'])) {
    return null;
  }
  return value as unknown as HomeSectionFlashSale;
}

/**
 * The blocks an admin arranged under "Phân khu Nổi bật" (plan/09 Q39), already
 * in order and already filled: the server leaves out a section with nothing to
 * show, so every entry renders.
 */
export function useHomeSections(): UseQueryResult<HomeSectionItem[], ApiError> {
  return useQuery<HomeSectionItem[], ApiError>({
    queryKey: ['home-sections'],
    queryFn: async () => {
      const sections = await apiClient.get(HOME_ENDPOINTS.HOME_SECTIONS);
      return sections.map((section) => ({ ...section, flashSale: toFlashSale(section.flashSale) }));
    },
    staleTime: 60 * 1000,
  });
}
