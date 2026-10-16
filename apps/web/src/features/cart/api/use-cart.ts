import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { CartDetailResponse } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export const CART_QUERY_KEY = ['cart'] as const;

export function useCart(): UseQueryResult<CartDetailResponse, ApiError> {
  return useQuery<CartDetailResponse, ApiError>({
    queryKey: CART_QUERY_KEY,
    queryFn: () => apiClient.get(CART_ENDPOINTS.CART),
    staleTime: 30 * 1000,
  });
}
