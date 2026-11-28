import { apiRequest, isRecord } from './api-client';

export type NotificationCategory = 'ALL' | 'ORDER' | 'PROMOTION' | 'SYSTEM';
export type NotificationActionType = 'VIEW_ORDER' | 'USE_VOUCHER' | 'EXPLORE_VENDOR' | 'NONE';

export interface UserNotificationItem {
  id: string;
  title: string;
  body: string;
  category: 'ORDER' | 'PROMOTION' | 'SYSTEM';
  isRead: boolean;
  createdAt: string;
  actionType: NotificationActionType;
  actionLabel: string | null;
  actionLink: string | null;
}

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

function readNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function extractArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter(isRecord);
  }
  if (!isRecord(payload)) return [];
  const data = payload['data'];
  if (Array.isArray(data)) {
    return data.filter(isRecord);
  }
  if (isRecord(data) && Array.isArray(data['items'])) {
    return data['items'].filter(isRecord);
  }
  return [];
}

export async function getUserNotifications(
  category?: NotificationCategory,
): Promise<UserNotificationItem[]> {
  const query = category && category !== 'ALL' ? `?category=${encodeURIComponent(category)}` : '';
  const payload = await apiRequest(`/user-profile/notifications${query}`);
  return extractArray(payload).map((raw, index) => {
    const rawCat = readString(raw['category'], 'SYSTEM');
    const normalizedCat: UserNotificationItem['category'] =
      rawCat === 'ORDER' || rawCat === 'PROMOTION' ? rawCat : 'SYSTEM';
    const rawAction = readString(raw['actionType'], 'NONE');
    const actionType: NotificationActionType =
      rawAction === 'VIEW_ORDER' || rawAction === 'USE_VOUCHER' || rawAction === 'EXPLORE_VENDOR'
        ? rawAction
        : 'NONE';

    return {
      id: readString(raw['id'], `notice-${String(index)}`),
      title: readString(raw['title'], 'Thông báo OCOPify'),
      body: readString(raw['body'] ?? raw['message'] ?? raw['content']),
      category: normalizedCat,
      isRead: raw['isRead'] === true || raw['unread'] === false,
      createdAt: readString(raw['createdAt'] ?? raw['date']),
      actionType,
      actionLabel: readNullableString(raw['actionLabel']),
      actionLink: readNullableString(raw['actionLink']),
    };
  });
}

export async function getUnreadNotificationCount(): Promise<number> {
  try {
    const payload = await apiRequest('/user-profile/notifications/unread-count');
    if (isRecord(payload)) {
      const data = isRecord(payload['data']) ? payload['data'] : payload;
      if (typeof data['unreadCount'] === 'number' && Number.isFinite(data['unreadCount'])) {
        return data['unreadCount'];
      }
    }
    return 0;
  } catch {
    return 0;
  }
}

export async function markNotificationAsRead(notificationId: string): Promise<boolean> {
  const encodedId = encodeURIComponent(notificationId);
  await apiRequest(`/user-profile/notifications/${encodedId}/read`, {
    method: 'PATCH',
  });
  return true;
}

export async function markAllNotificationsAsRead(): Promise<number> {
  const payload = await apiRequest('/user-profile/notifications/read-all', {
    method: 'PATCH',
  });
  if (isRecord(payload)) {
    const data = isRecord(payload['data']) ? payload['data'] : payload;
    if (typeof data['updatedCount'] === 'number') {
      return data['updatedCount'];
    }
  }
  return 0;
}
