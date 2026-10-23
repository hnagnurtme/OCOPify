import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CHECKOUT_ENDPOINTS } from '@/features/checkout/endpoints';
import type { OrderDetailResponse } from '@/features/checkout/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useConfirmDelivery(): UseMutationResult<OrderDetailResponse, ApiError, string> {
  const queryClient = useQueryClient();

  return useMutation<OrderDetailResponse, ApiError, string>({
    mutationFn: (subOrderId: string) =>
      apiClient.post(CHECKOUT_ENDPOINTS.CONFIRM_DELIVERY, undefined, {
        params: { subOrderId },
      }),
    onSuccess: (updatedOrder) => {
      void queryClient.invalidateQueries({ queryKey: ['order-detail', updatedOrder.orderCode] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });
}
