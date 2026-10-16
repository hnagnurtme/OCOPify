import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { CartDetailResponse, SetDeliveryAddressInput } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { CART_QUERY_KEY } from './use-cart';

export function useSetCartDeliveryAddress(): UseMutationResult<
  CartDetailResponse,
  ApiError,
  string
> {
  const queryClient = useQueryClient();

  return useMutation<CartDetailResponse, ApiError, string>({
    mutationFn: (addressId: string) => {
      const body: SetDeliveryAddressInput = { addressId };
      return apiClient.put(CART_ENDPOINTS.DELIVERY_ADDRESS, body);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(CART_QUERY_KEY, data);
    },
  });
}
