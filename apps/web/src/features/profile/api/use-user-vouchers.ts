import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { PROFILE_ENDPOINTS } from '@/features/profile/endpoints';
import type {
  PaginationMeta,
  UserVoucherItem,
  UserVouchersPaginatedResult,
} from '@/features/profile/types';
import { rawRequest, type ApiError } from '@/lib/http/client';

export const USER_VOUCHERS_QUERY_KEY = ['user-vouchers'] as const;

export function useUserVouchers(
  type?: 'ALL' | 'PLATFORM' | 'VENDOR',
  searchQuery?: string,
  page = 1,
  limit = 6,
): UseQueryResult<UserVouchersPaginatedResult, ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery<UserVouchersPaginatedResult, ApiError>({
    queryKey: [...USER_VOUCHERS_QUERY_KEY, type, searchQuery, page, limit],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (type && type !== 'ALL') params.append('type', type);
      if (searchQuery?.trim()) params.append('q', searchQuery.trim());
      params.append('page', String(page));
      params.append('limit', String(limit));
      const queryStr = params.toString();
      const url = `${PROFILE_ENDPOINTS.VOUCHERS}?${queryStr}`;
      const envelope = await rawRequest<{ data: UserVoucherItem[]; meta: PaginationMeta }>(url, {
        method: 'GET',
        preserveEnvelope: true,
      });

      return {
        items: envelope.data,
        meta: envelope.meta,
      };
    },
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
    placeholderData: keepPreviousData,
  });
}
