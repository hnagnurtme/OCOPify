import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_ENDPOINTS } from '@/features/vendors/endpoints';
import type { VendorDetailItem } from '@/features/vendors/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useVendorDetail(
  slug: string | undefined,
): UseQueryResult<VendorDetailItem, ApiError> {
  return useQuery<VendorDetailItem, ApiError>({
    queryKey: ['vendors', 'detail', slug],
    queryFn: async () => {
      if (!slug) throw new Error('Vendor slug is required');
      const raw: unknown = await apiClient.get(VENDOR_ENDPOINTS.VENDOR_DETAIL, {
        params: { slug },
      });

      // Handle nested envelope { data: vendor }
      if (raw && typeof raw === 'object' && 'data' in raw && !('displayName' in raw) && raw.data) {
        return (raw as { data: VendorDetailItem }).data;
      }

      return raw as VendorDetailItem;
    },
    enabled: Boolean(slug),
    staleTime: 5 * 60 * 1000,
  });
}
