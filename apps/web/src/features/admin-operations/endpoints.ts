import type { paths } from '@repo/api-contract';

/**
 * The four read paths of `modules/admin-insights` this feature draws on
 * (`plan/09-platform-admin.md` §3.3, §3.7), and the one write path: the shop
 * suspension of `modules/vendors` (Q32) — `POST` locks, `DELETE` lifts.
 *
 * `satisfies Record<string, keyof paths>` keeps a typo here a compile error
 * rather than a 404 at runtime.
 */
export const ADMIN_OPERATIONS_ENDPOINTS = {
  VENDOR_OPERATIONS: '/api/v1/admin/vendor-operations',
  VENDOR_OPERATIONS_STATS: '/api/v1/admin/vendor-operations/stats',
  CERTIFICATION_EXPIRIES: '/api/v1/admin/certification-expiries',
  CERTIFICATION_EXPIRIES_STATS: '/api/v1/admin/certification-expiries/stats',
  VENDOR_SUSPENSION: '/api/v1/admin/vendors/{id}/suspension',
} as const satisfies Record<string, keyof paths>;
