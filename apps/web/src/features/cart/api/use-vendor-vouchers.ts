import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { VendorVoucherItem } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export const VENDOR_VOUCHERS_QUERY_KEY = (vendorId?: string) =>
  ['cart', 'vendor-vouchers', vendorId] as const;

export function useVendorVouchers(
  vendorId?: string,
): UseQueryResult<VendorVoucherItem[], ApiError> {
  return useQuery<VendorVoucherItem[], ApiError>({
    queryKey: VENDOR_VOUCHERS_QUERY_KEY(vendorId),
    queryFn: () =>
      apiClient.get(CART_ENDPOINTS.VENDOR_VOUCHERS, {
        params: { vendorId },
      }),
    enabled: Boolean(vendorId),
    staleTime: 60 * 1000,
  });
}
