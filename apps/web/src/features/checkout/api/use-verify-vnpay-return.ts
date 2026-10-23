import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CHECKOUT_ENDPOINTS } from '@/features/checkout/endpoints';
import { apiClient, type ApiError } from '@/lib/http/client';

export interface VerifyVnpayReturnVariables {
  orderCode: string;
  vnpParams: Record<string, string>;
}

export function useVerifyVnpayReturn(): UseMutationResult<
  unknown,
  ApiError,
  VerifyVnpayReturnVariables
> {
  const queryClient = useQueryClient();

  return useMutation<unknown, ApiError, VerifyVnpayReturnVariables>({
    mutationFn: ({ vnpParams }) =>
      apiClient.post(CHECKOUT_ENDPOINTS.PAYMENT_WEBHOOK, vnpParams as unknown as never, {
        params: { provider: 'vnpay' },
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['order-detail', variables.orderCode] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
    },
  });
}
