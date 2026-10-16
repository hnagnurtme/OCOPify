import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { CartCountResponse } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export const CART_COUNT_QUERY_KEY = ['cart', 'count'] as const;

export function useCartCount(): UseQueryResult<CartCountResponse, ApiError> {
  return useQuery<CartCountResponse, ApiError>({
    queryKey: CART_COUNT_QUERY_KEY,
    queryFn: () => apiClient.get(CART_ENDPOINTS.COUNT),
    staleTime: 15 * 1000,
  });
}
