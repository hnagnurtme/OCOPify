import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { PROFILE_ENDPOINTS } from '@/features/profile/endpoints';
import type { UserNotificationItem } from '@/features/profile/types';
import { rawRequest, type ApiError } from '@/lib/http/client';

export const USER_NOTIFICATIONS_QUERY_KEY = ['user-notifications'] as const;

export function useUserNotifications(
  category?: 'ALL' | 'ORDER' | 'PROMOTION' | 'SYSTEM',
): UseQueryResult<UserNotificationItem[], ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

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
    staleTime: 30 * 1000,
  });
}
