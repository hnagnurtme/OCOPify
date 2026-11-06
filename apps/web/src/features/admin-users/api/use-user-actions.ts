import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { ADMIN_USER_ENDPOINTS } from '@/features/admin-users/endpoints';
import type {
  AdminUserDetail,
  UpdateUserDeskBody,
  UpdateUserRoleBody,
  UpdateUserStatusBody,
} from '@/features/admin-users/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminUsersKeys } from './keys';

/*
 * Written out one by one rather than through a helper taking a path: the body
 * type is derived from the literal path, and a helper over a union of paths
 * cannot resolve it without a cast.
 */

export interface UpdateUserStatusVariables {
  id: string;
  body: UpdateUserStatusBody;
}

/**
 * Flipping `isActive` changes the row the table shows, so the detail *and* every
 * cached list go stale at once (plan/04 §7).
 */
export function useUpdateUserStatus(): UseMutationResult<
  AdminUserDetail,
  ApiError,
  UpdateUserStatusVariables
> {
  const queryClient = useQueryClient();

  return useMutation<AdminUserDetail, ApiError, UpdateUserStatusVariables>({
    mutationFn: ({ id, body }) =>
      apiClient.patch(ADMIN_USER_ENDPOINTS.STATUS, body, { params: { id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
  });
}

export interface UpdateUserRoleVariables {
  id: string;
  body: UpdateUserRoleBody;
}

export function useUpdateUserRole(): UseMutationResult<
  AdminUserDetail,
  ApiError,
  UpdateUserRoleVariables
> {
  const queryClient = useQueryClient();

  return useMutation<AdminUserDetail, ApiError, UpdateUserRoleVariables>({
    mutationFn: ({ id, body }) =>
      apiClient.patch(ADMIN_USER_ENDPOINTS.ROLE, body, { params: { id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
  });
}

export interface UpdateUserDeskVariables {
  id: string;
  body: UpdateUserDeskBody;
}

/** A desk change revokes the target's sessions server-side; the list shows the desk too. */
export function useUpdateUserDesk(): UseMutationResult<
  AdminUserDetail,
  ApiError,
  UpdateUserDeskVariables
> {
  const queryClient = useQueryClient();

  return useMutation<AdminUserDetail, ApiError, UpdateUserDeskVariables>({
    mutationFn: ({ id, body }) =>
      apiClient.patch(ADMIN_USER_ENDPOINTS.DESK, body, { params: { id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminUsersKeys.all });
    },
  });
}

/**
 * Starts the ordinary forgot-password mail for the user. Changes no row, so it
 * invalidates nothing (plan/04 §7).
 */
export function useTriggerPasswordReset(): UseMutationResult<undefined, ApiError, string> {
  return useMutation<undefined, ApiError, string>({
    mutationFn: async (id) => {
      await apiClient.post(ADMIN_USER_ENDPOINTS.PASSWORD_RESET, undefined, { params: { id } });
    },
  });
}

/**
 * One audited call per reveal. The number is returned to the caller and kept in
 * component state only: a `useMutation` result is never put in the query cache,
 * so it does not outlive the panel.
 */
export function useRevealUserPhone(): UseMutationResult<string | null, ApiError, string> {
  return useMutation<string | null, ApiError, string>({
    mutationFn: async (id) => {
      const result = await apiClient.post(ADMIN_USER_ENDPOINTS.REVEAL_PHONE, undefined, {
        params: { id },
      });
      return result.phoneNumber;
    },
  });
}
