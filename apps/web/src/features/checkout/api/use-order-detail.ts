import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { CHECKOUT_ENDPOINTS } from '@/features/checkout/endpoints';
import type { OrderDetailResponse } from '@/features/checkout/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export const ORDER_DETAIL_QUERY_KEY = ['order-detail'] as const;

export function useOrderDetail(
  orderCode: string | undefined,
  enableAutoPolling = true,
): UseQueryResult<OrderDetailResponse, ApiError> {
  return useQuery<OrderDetailResponse, ApiError>({
    queryKey: [...ORDER_DETAIL_QUERY_KEY, orderCode],
    queryFn: () =>
      apiClient.get(CHECKOUT_ENDPOINTS.ORDER_DETAIL, {
        params: { orderCode: orderCode ?? '' },
      }),
    enabled: Boolean(orderCode),
    refetchInterval: (query) => {
      if (!enableAutoPolling) return false;
      const data = query.state.data;
      if (data?.status === 'PENDING_PAYMENT') {
        return 3000;
      }
      return false;
    },
    staleTime: 5000,
  });
}
