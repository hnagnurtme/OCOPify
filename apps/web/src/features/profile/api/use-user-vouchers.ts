import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { PROFILE_ENDPOINTS } from '@/features/profile/endpoints';
import type { UserVoucherItem } from '@/features/profile/types';
import { rawRequest, type ApiError } from '@/lib/http/client';

export const USER_VOUCHERS_QUERY_KEY = ['user-vouchers'] as const;

export function useUserVouchers(
  type?: 'ALL' | 'PLATFORM' | 'VENDOR',
  searchQuery?: string,
): UseQueryResult<UserVoucherItem[], ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery<UserVoucherItem[], ApiError>({
    queryKey: [...USER_VOUCHERS_QUERY_KEY, type, searchQuery],
    queryFn: () => {
      const params = new URLSearchParams();
      if (type && type !== 'ALL') params.append('type', type);
      if (searchQuery?.trim()) params.append('q', searchQuery.trim());
      const queryStr = params.toString();
      const url = queryStr
        ? `${PROFILE_ENDPOINTS.VOUCHERS}?${queryStr}`
        : PROFILE_ENDPOINTS.VOUCHERS;
      return rawRequest<UserVoucherItem[]>(url, { method: 'GET' });
    },
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
  });
}
