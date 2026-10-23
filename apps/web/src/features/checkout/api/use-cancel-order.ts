import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CHECKOUT_ENDPOINTS } from '@/features/checkout/endpoints';
import type { CancelOrderDto, OrderDetailResponse } from '@/features/checkout/types';
import { apiClient, type ApiError } from '@/lib/http/client';

interface CancelOrderVariables {
  orderCode: string;
  body?: CancelOrderDto;
}

export function useCancelOrder(): UseMutationResult<
  OrderDetailResponse,
  ApiError,
  CancelOrderVariables
> {
  const queryClient = useQueryClient();

  return useMutation<OrderDetailResponse, ApiError, CancelOrderVariables>({
    mutationFn: ({ orderCode, body }) =>
      apiClient.post(CHECKOUT_ENDPOINTS.CANCEL_ORDER, body, {
        params: { orderCode },
      }),
    onSuccess: (updatedOrder) => {
      void queryClient.invalidateQueries({ queryKey: ['order-detail', updatedOrder.orderCode] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });
}
