import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { CartDetailResponse, UpdateCartItemInput } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { CART_QUERY_KEY } from './use-cart';
import { CART_COUNT_QUERY_KEY } from './use-cart-count';

interface UpdateCartItemParams {
  itemId: string;
  data: UpdateCartItemInput;
}

export function useUpdateCartItem(): UseMutationResult<
  CartDetailResponse,
  ApiError,
  UpdateCartItemParams
> {
  const queryClient = useQueryClient();

  return useMutation<CartDetailResponse, ApiError, UpdateCartItemParams>({
    mutationFn: ({ itemId, data }: UpdateCartItemParams) =>
      apiClient.patch(CART_ENDPOINTS.ITEM_BY_ID, data, {
        params: { itemId },
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(CART_QUERY_KEY, data);
      void queryClient.invalidateQueries({ queryKey: CART_COUNT_QUERY_KEY });
    },
  });
}
