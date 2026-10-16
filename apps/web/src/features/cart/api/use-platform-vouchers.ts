import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { PlatformVoucherItem } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export const PLATFORM_VOUCHERS_QUERY_KEY = ['cart', 'platform-vouchers'] as const;

export function usePlatformVouchers(): UseQueryResult<PlatformVoucherItem[], ApiError> {
  return useQuery<PlatformVoucherItem[], ApiError>({
    queryKey: PLATFORM_VOUCHERS_QUERY_KEY,
    queryFn: () => apiClient.get(CART_ENDPOINTS.PLATFORM_VOUCHERS),
    staleTime: 60 * 1000,
  });
}
