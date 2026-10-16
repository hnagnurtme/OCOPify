import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { PROFILE_ENDPOINTS } from '@/features/profile/endpoints';
import type { UserOrderItem } from '@/features/profile/types';
import { rawRequest, type ApiError } from '@/lib/http/client';

export const USER_ORDERS_QUERY_KEY = ['user-orders'] as const;

export function useUserOrders(
  status?: string,
  searchQuery?: string,
): UseQueryResult<UserOrderItem[], ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery<UserOrderItem[], ApiError>({
    queryKey: [...USER_ORDERS_QUERY_KEY, status, searchQuery],
    queryFn: () => {
      const params = new URLSearchParams();
      if (status && status !== 'ALL') params.append('status', status);
      if (searchQuery?.trim()) params.append('q', searchQuery.trim());
      const queryStr = params.toString();
      const url = queryStr ? `${PROFILE_ENDPOINTS.ORDERS}?${queryStr}` : PROFILE_ENDPOINTS.ORDERS;
      return rawRequest<UserOrderItem[]>(url, { method: 'GET' });
    },
    enabled: isAuthenticated,
    staleTime: 30 * 1000,
  });
}
