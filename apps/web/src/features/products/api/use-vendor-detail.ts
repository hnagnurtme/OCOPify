import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { components } from '@repo/api-contract';

import { PRODUCT_ENDPOINTS } from '@/features/products/endpoints';
import { apiClient, type ApiError } from '@/lib/http/client';

export type VendorDetailItem = components['schemas']['VendorCardResponseDto']['data'];

export function useVendorDetail(
  slug: string | undefined,
): UseQueryResult<VendorDetailItem, ApiError> {
  return useQuery<VendorDetailItem, ApiError>({
    queryKey: ['vendors', 'detail', slug],
    queryFn: async () => {
      if (!slug) throw new Error('Vendor slug is required');
      return apiClient.get(PRODUCT_ENDPOINTS.VENDOR_DETAIL, {
        params: { slug },
      });
    },
    enabled: Boolean(slug),
    staleTime: 5 * 60 * 1000,
  });
}
