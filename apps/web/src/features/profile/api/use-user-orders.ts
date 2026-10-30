import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { PROFILE_ENDPOINTS } from '@/features/profile/endpoints';
import type {
  PaginationMeta,
  UserOrderItem,
  UserOrdersPaginatedResult,
} from '@/features/profile/types';
import { rawRequest, type ApiError } from '@/lib/http/client';

export const USER_ORDERS_QUERY_KEY = ['user-orders'] as const;

export function useUserOrders(
  status?: string,
  searchQuery?: string,
  page = 1,
  limit = 10,
): UseQueryResult<UserOrdersPaginatedResult, ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery<UserOrdersPaginatedResult, ApiError>({
    queryKey: [...USER_ORDERS_QUERY_KEY, status, searchQuery, page, limit],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (status && status !== 'ALL') params.append('status', status);
      if (searchQuery?.trim()) params.append('q', searchQuery.trim());
      params.append('page', String(page));
      params.append('limit', String(limit));
      const queryStr = params.toString();
      const url = `${PROFILE_ENDPOINTS.ORDERS}?${queryStr}`;
      const envelope = await rawRequest<{ data: UserOrderItem[]; meta: PaginationMeta }>(url, {
        method: 'GET',
        preserveEnvelope: true,
      });

      return {
        items: envelope.data,
        meta: envelope.meta,
      };
    },
    enabled: isAuthenticated,
    staleTime: 30 * 1000,
    placeholderData: keepPreviousData,
  });
}
