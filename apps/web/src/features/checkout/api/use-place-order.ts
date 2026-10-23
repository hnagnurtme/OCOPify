import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CART_QUERY_KEY } from '@/features/cart';
import { CHECKOUT_ENDPOINTS } from '@/features/checkout/endpoints';
import type { OrderDetailResponse, PlaceOrderDto } from '@/features/checkout/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function usePlaceOrder(): UseMutationResult<OrderDetailResponse, ApiError, PlaceOrderDto> {
  const queryClient = useQueryClient();

  return useMutation<OrderDetailResponse, ApiError, PlaceOrderDto>({
    mutationFn: (data: PlaceOrderDto) => apiClient.post(CHECKOUT_ENDPOINTS.CHECKOUT, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['cart-count'] });
    },
  });
}
