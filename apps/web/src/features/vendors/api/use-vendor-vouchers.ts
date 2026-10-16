import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_ENDPOINTS } from '@/features/vendors/endpoints';
import type { VendorVoucherItem } from '@/features/vendors/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useVendorVouchers(
  slug: string | undefined,
): UseQueryResult<VendorVoucherItem[], ApiError> {
  return useQuery<VendorVoucherItem[], ApiError>({
    queryKey: ['vendors', 'vouchers', slug],
    queryFn: async () => {
      if (!slug) throw new Error('Vendor slug is required');
      const raw: unknown = await apiClient.get(VENDOR_ENDPOINTS.VENDOR_VOUCHERS, {
        params: { slug },
      });

      // Handle raw array or nested envelope { data: [...] }
      if (Array.isArray(raw)) {
        return raw as VendorVoucherItem[];
      }
      if (raw && typeof raw === 'object' && 'data' in raw && Array.isArray(raw.data)) {
        return (raw as { data: VendorVoucherItem[] }).data;
      }

      return [];
    },
    enabled: Boolean(slug),
    staleTime: 5 * 60 * 1000,
  });
}
