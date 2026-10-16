import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { UserAddressResponse } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export const USER_ADDRESSES_QUERY_KEY = ['user-addresses'] as const;

export function useUserAddresses(): UseQueryResult<UserAddressResponse[], ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery<UserAddressResponse[], ApiError>({
    queryKey: USER_ADDRESSES_QUERY_KEY,
    queryFn: () => apiClient.get(CART_ENDPOINTS.USER_ADDRESSES),
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
  });
}
