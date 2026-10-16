import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { AddToCartInput, CartDetailResponse } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { CART_QUERY_KEY } from './use-cart';
import { CART_COUNT_QUERY_KEY } from './use-cart-count';

export function useAddToCart(): UseMutationResult<CartDetailResponse, ApiError, AddToCartInput> {
  const queryClient = useQueryClient();

  return useMutation<CartDetailResponse, ApiError, AddToCartInput>({
    mutationFn: (body: AddToCartInput) =>
      apiClient.post(CART_ENDPOINTS.ITEMS, {
        variantId: body.variantId,
        quantity: body.quantity ?? 1,
        buyNow: body.buyNow ?? false,
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(CART_QUERY_KEY, data);
      void queryClient.invalidateQueries({ queryKey: CART_COUNT_QUERY_KEY });
    },
  });
}
