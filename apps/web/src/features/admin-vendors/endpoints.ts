import type { paths } from '@repo/api-contract';

/**
 * `/admin/vendors` talks to `admin/vendors` and nothing else (plan/03 §6.1).
 * `satisfies Record<string, keyof paths>` keeps a typo a compile error rather
 * than a 404 at runtime. Suspension (`…/{id}/suspension`) is deliberately not
 * here: it lives in `features/admin-operations` (DR-0041, Q32).
 */
export const ADMIN_VENDOR_ENDPOINTS = {
  LIST: '/api/v1/admin/vendors',
  DETAIL: '/api/v1/admin/vendors/{id}',
  PROFILE: '/api/v1/admin/vendors/{id}/profile',
  OPERATION: '/api/v1/admin/vendors/{id}/operation',
  FEATURED: '/api/v1/admin/vendors/{id}/featured',
  PROVINCES: '/api/v1/provinces',
} as const satisfies Record<string, keyof paths>;
