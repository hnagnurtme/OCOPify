import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CHECKOUT_ENDPOINTS } from '@/features/checkout/endpoints';
import type { OrderDetailResponse, SwitchPaymentMethodDto } from '@/features/checkout/types';
import { apiClient, type ApiError } from '@/lib/http/client';

interface SwitchPaymentVariables {
  orderCode: string;
  body: SwitchPaymentMethodDto;
}

export function useSwitchPaymentMethod(): UseMutationResult<
  OrderDetailResponse,
  ApiError,
  SwitchPaymentVariables
> {
  const queryClient = useQueryClient();

  return useMutation<OrderDetailResponse, ApiError, SwitchPaymentVariables>({
    mutationFn: ({ orderCode, body }) =>
      apiClient.post(CHECKOUT_ENDPOINTS.SWITCH_PAYMENT_METHOD, body, {
        params: { orderCode },
      }),
    onSuccess: (updatedOrder) => {
      void queryClient.invalidateQueries({ queryKey: ['order-detail', updatedOrder.orderCode] });
    },
  });
}
