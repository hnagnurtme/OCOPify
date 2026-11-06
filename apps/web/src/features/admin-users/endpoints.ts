import type { paths } from '@repo/api-contract';

/**
 * `/admin/users` talks to `admin/users` and nothing else (DR-0011).
 * `satisfies Record<string, keyof paths>` keeps a typo a compile error rather
 * than a 404 at runtime.
 */
export const ADMIN_USER_ENDPOINTS = {
  USERS: '/api/v1/admin/users',
  USER: '/api/v1/admin/users/{id}',
  STATUS: '/api/v1/admin/users/{id}/status',
  ROLE: '/api/v1/admin/users/{id}/role',
  DESK: '/api/v1/admin/users/{id}/desk',
  REVEAL_PHONE: '/api/v1/admin/users/{id}/reveal-phone',
  PASSWORD_RESET: '/api/v1/admin/users/{id}/password-reset',
} as const satisfies Record<string, keyof paths>;
