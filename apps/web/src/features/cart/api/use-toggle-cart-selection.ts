import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { CartDetailResponse, ToggleCartSelectionInput } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { CART_QUERY_KEY } from './use-cart';

export function useToggleCartSelection(): UseMutationResult<
  CartDetailResponse,
  ApiError,
  ToggleCartSelectionInput
> {
  const queryClient = useQueryClient();

  return useMutation<CartDetailResponse, ApiError, ToggleCartSelectionInput>({
    mutationFn: (data: ToggleCartSelectionInput) => apiClient.patch(CART_ENDPOINTS.SELECTION, data),
    onSuccess: (data) => {
      queryClient.setQueryData(CART_QUERY_KEY, data);
    },
  });
}
