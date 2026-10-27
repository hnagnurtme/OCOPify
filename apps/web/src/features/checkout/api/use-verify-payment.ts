import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CHECKOUT_ENDPOINTS } from '@/features/checkout/endpoints';
import type { OrderDetailResponse } from '@/features/checkout/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useVerifyPayment(): UseMutationResult<OrderDetailResponse, ApiError, string> {
  const queryClient = useQueryClient();

  return useMutation<OrderDetailResponse, ApiError, string>({
    mutationFn: (orderCode: string) =>
      apiClient.post(CHECKOUT_ENDPOINTS.VERIFY_PAYMENT, undefined, {
        params: { orderCode },
      }),
    onSuccess: (updatedOrder) => {
      void queryClient.invalidateQueries({ queryKey: ['order-detail', updatedOrder.orderCode] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });
}
