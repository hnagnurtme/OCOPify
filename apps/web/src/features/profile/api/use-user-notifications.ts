import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { PROFILE_ENDPOINTS } from '@/features/profile/endpoints';
import type {
  MarkAllNotificationsReadResponse,
  MarkNotificationReadResponse,
  UnreadNotificationCountResponse,
  UserNotificationItem,
} from '@/features/profile/types';
import { rawRequest, type ApiError } from '@/lib/http/client';
import { useLiveAwareInterval } from '@/lib/realtime';

export const USER_NOTIFICATIONS_QUERY_KEY = ['user-notifications'] as const;
export const USER_NOTIFICATIONS_UNREAD_COUNT_QUERY_KEY = [
  'user-notifications-unread-count',
] as const;

const POLL_INTERVAL_MS = 15 * 1000;

export function useUserNotifications(
  category?: 'ALL' | 'ORDER' | 'PROMOTION' | 'SYSTEM',
): UseQueryResult<UserNotificationItem[], ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  const refetchInterval = useLiveAwareInterval(POLL_INTERVAL_MS);

  return useQuery<UserNotificationItem[], ApiError>({
    queryKey: [...USER_NOTIFICATIONS_QUERY_KEY, category],
    queryFn: () => {
      const params = new URLSearchParams();
      if (category && category !== 'ALL') params.append('category', category);
      const queryStr = params.toString();
      const url = queryStr
        ? `${PROFILE_ENDPOINTS.NOTIFICATIONS}?${queryStr}`
        : PROFILE_ENDPOINTS.NOTIFICATIONS;
      return rawRequest<UserNotificationItem[]>(url, { method: 'GET' });
    },
    enabled: isAuthenticated,
    staleTime: 10 * 1000,
    refetchInterval,
  });
}

export function useUnreadNotificationCount(): UseQueryResult<
  UnreadNotificationCountResponse,
  ApiError
> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  const refetchInterval = useLiveAwareInterval(POLL_INTERVAL_MS);

  return useQuery<UnreadNotificationCountResponse, ApiError>({
    queryKey: USER_NOTIFICATIONS_UNREAD_COUNT_QUERY_KEY,
    queryFn: () =>
      rawRequest<UnreadNotificationCountResponse>(PROFILE_ENDPOINTS.NOTIFICATIONS_UNREAD_COUNT, {
        method: 'GET',
      }),
    enabled: isAuthenticated,
    staleTime: 10 * 1000,
    refetchInterval,
  });
}

export function useMarkNotificationRead(): UseMutationResult<
  MarkNotificationReadResponse,
  ApiError,
  string
> {
  const queryClient = useQueryClient();

  return useMutation<MarkNotificationReadResponse, ApiError, string>({
    mutationFn: (notificationId: string) =>
      rawRequest<MarkNotificationReadResponse>(
        `${PROFILE_ENDPOINTS.NOTIFICATIONS}/${notificationId}/read`,
        {
          method: 'PATCH',
        },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_NOTIFICATIONS_QUERY_KEY });
      void queryClient.invalidateQueries({
        queryKey: USER_NOTIFICATIONS_UNREAD_COUNT_QUERY_KEY,
      });
    },
  });
}

export function useMarkAllNotificationsRead(): UseMutationResult<
  MarkAllNotificationsReadResponse,
  ApiError,
  undefined
> {
  const queryClient = useQueryClient();

  return useMutation<MarkAllNotificationsReadResponse, ApiError, undefined>({
    mutationFn: () =>
      rawRequest<MarkAllNotificationsReadResponse>(PROFILE_ENDPOINTS.NOTIFICATIONS_READ_ALL, {
        method: 'PATCH',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_NOTIFICATIONS_QUERY_KEY });
      void queryClient.invalidateQueries({
        queryKey: USER_NOTIFICATIONS_UNREAD_COUNT_QUERY_KEY,
      });
    },
  });
}
