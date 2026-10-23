import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { components } from '@repo/api-contract';

import { apiClient, type ApiError } from '@/lib/http/client';

export type RequestRefundInput = components['schemas']['RequestRefundDto'];
export type RefundReason = RequestRefundInput['reason'];
export type RefundDestinationType = RequestRefundInput['refundDestinationType'];
export type BankAccountInput = NonNullable<RequestRefundInput['bankAccount']>;

export interface RefundResponse {
  id: string;
  refundCode: string;
  orderId: string;
  subOrderId: string;
  status: string;
  amountMinor: number;
}

export function useRequestRefund(): UseMutationResult<
  RefundResponse,
  ApiError,
  RequestRefundInput
> {
  const queryClient = useQueryClient();

  return useMutation<RefundResponse, ApiError, RequestRefundInput>({
    mutationFn: (body) => apiClient.post('/api/v1/logistics/refunds/request', body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['order-detail'] });
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['user-orders'] });
    },
  });
}
