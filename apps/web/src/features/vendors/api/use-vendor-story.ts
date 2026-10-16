import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_ENDPOINTS } from '@/features/vendors/endpoints';
import type { VendorStoryItem } from '@/features/vendors/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useVendorStory(
  slug: string | undefined,
): UseQueryResult<VendorStoryItem | null, ApiError> {
  return useQuery<VendorStoryItem | null, ApiError>({
    queryKey: ['vendors', 'story', slug],
    queryFn: async () => {
      if (!slug) throw new Error('Vendor slug is required');
      const raw: unknown = await apiClient.get(VENDOR_ENDPOINTS.VENDOR_STORY, {
        params: { slug },
      });

      if (!raw) return null;

      // Handle nested envelope { data: story }
      if (
        typeof raw === 'object' &&
        'data' in raw &&
        !('farmerCount' in raw) &&
        !('body' in raw) &&
        raw.data
      ) {
        return (raw as { data: VendorStoryItem }).data;
      }

      return raw as VendorStoryItem;
    },
    enabled: Boolean(slug),
    staleTime: 10 * 60 * 1000,
  });
}
