import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { CHECKOUT_ENDPOINTS } from '@/features/checkout/endpoints';
import type { OrderStatementDisputeResponse } from '@/features/checkout/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useOrderStatement(
  orderCode: string | undefined,
  enabled = true,
): UseQueryResult<OrderStatementDisputeResponse, ApiError> {
  return useQuery<OrderStatementDisputeResponse, ApiError>({
    queryKey: ['order-statement', orderCode],
    queryFn: () =>
      apiClient.get(CHECKOUT_ENDPOINTS.ORDER_STATEMENT, {
        params: { orderCode: orderCode ?? '' },
      }),
    enabled: Boolean(orderCode) && enabled,
    staleTime: 60 * 1000,
  });
}
