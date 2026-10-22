import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { CHECKOUT_ENDPOINTS } from '@/features/checkout/endpoints';
import type { OrderListItemResponse } from '@/features/checkout/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export const MY_ORDERS_QUERY_KEY = ['my-orders'] as const;

export function useMyOrders(status?: string): UseQueryResult<OrderListItemResponse[], ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery<OrderListItemResponse[], ApiError>({
    queryKey: [...MY_ORDERS_QUERY_KEY, status],
    queryFn: () =>
      apiClient.get(
        CHECKOUT_ENDPOINTS.MY_ORDERS,
        status && status !== 'ALL' ? { params: { status } } : undefined,
      ),
    enabled: isAuthenticated,
    staleTime: 15 * 1000,
  });
}
