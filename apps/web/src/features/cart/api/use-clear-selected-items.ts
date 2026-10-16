import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { CartDetailResponse } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { CART_QUERY_KEY } from './use-cart';
import { CART_COUNT_QUERY_KEY } from './use-cart-count';

export function useClearSelectedItems(): UseMutationResult<CartDetailResponse, ApiError, void> {
  const queryClient = useQueryClient();

  return useMutation<CartDetailResponse, ApiError>({
    mutationFn: () => apiClient.delete(CART_ENDPOINTS.ITEMS),
    onSuccess: (data) => {
      queryClient.setQueryData(CART_QUERY_KEY, data);
      void queryClient.invalidateQueries({ queryKey: CART_COUNT_QUERY_KEY });
    },
  });
}
