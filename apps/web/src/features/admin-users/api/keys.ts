import type { AdminUserQuery } from '@/features/admin-users/types';

/**
 * Query keys as a factory (rule 04 §D3). The key holds `q`, which may be part
 * of an email: it lives in the tab's memory only, so this feature must never
 * be wrapped in a persisted query client (plan/04 §8.3).
 */
export const adminUsersKeys = {
  all: ['admin-users'] as const,
  list: (query: AdminUserQuery) => [...adminUsersKeys.all, 'list', query] as const,
  detail: (id: string) => [...adminUsersKeys.all, 'detail', id] as const,
} as const;
