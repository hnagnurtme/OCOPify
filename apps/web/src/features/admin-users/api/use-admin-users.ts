import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_USER_ENDPOINTS } from '@/features/admin-users/endpoints';
import type {
  AdminUserDetail,
  AdminUserList,
  AdminUserListParams,
  AdminUserQuery,
} from '@/features/admin-users/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminUsersKeys } from './keys';

/**
 * One page of users. `getEnvelope`, not `get`: `meta` is a sibling of `data`
 * and carries the page count. `keepPreviousData` keeps the table on screen
 * while a filter changes, so typing in the search box does not blank it.
 */
export function useAdminUsers(query: AdminUserQuery): UseQueryResult<AdminUserList, ApiError> {
  return useQuery<AdminUserList, ApiError>({
    queryKey: adminUsersKeys.list(query),
    queryFn: async () => {
      const params: AdminUserListParams = {
        page: query.page,
        limit: query.limit,
        ...(query.role === undefined ? {} : { role: query.role }),
        ...(query.isActive === undefined ? {} : { isActive: String(query.isActive) }),
        ...(query.isEmailVerified === undefined
          ? {}
          : { isEmailVerified: String(query.isEmailVerified) }),
        ...(query.vendorId === undefined ? {} : { vendorId: query.vendorId }),
        ...(query.q === undefined || query.q === '' ? {} : { q: query.q }),
      };
      const envelope = await apiClient.getEnvelope(ADMIN_USER_ENDPOINTS.USERS, { params });
      return { items: envelope.data, meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function useAdminUser(id: string | null): UseQueryResult<AdminUserDetail, ApiError> {
  return useQuery<AdminUserDetail, ApiError>({
    queryKey: adminUsersKeys.detail(id ?? ''),
    queryFn: () => apiClient.get(ADMIN_USER_ENDPOINTS.USER, { params: { id: id ?? '' } }),
    enabled: id !== null,
  });
}
