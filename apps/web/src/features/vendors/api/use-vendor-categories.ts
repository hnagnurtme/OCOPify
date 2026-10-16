import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_ENDPOINTS } from '@/features/vendors/endpoints';
import type { VendorCategoryItem } from '@/features/vendors/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useVendorCategories(
  slug: string | undefined,
): UseQueryResult<VendorCategoryItem[], ApiError> {
  return useQuery<VendorCategoryItem[], ApiError>({
    queryKey: ['vendors', 'categories', slug],
    queryFn: async () => {
      if (!slug) throw new Error('Vendor slug is required');
      const raw: unknown = await apiClient.get(VENDOR_ENDPOINTS.VENDOR_CATEGORIES, {
        params: { slug },
      });

      if (Array.isArray(raw)) {
        return raw as VendorCategoryItem[];
      }
      if (raw && typeof raw === 'object' && 'data' in raw && Array.isArray(raw.data)) {
        return (raw as { data: VendorCategoryItem[] }).data;
      }

      return [];
    },
    enabled: Boolean(slug),
    staleTime: 5 * 60 * 1000,
  });
}
