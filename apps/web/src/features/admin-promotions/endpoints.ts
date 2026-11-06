import type { paths } from '@repo/api-contract';

/**
 * The platform voucher screen talks to `admin/platform-vouchers` and the
 * monthly budget `admin/platform-voucher-budgets` (plan/09 §3.4, Q35). `satisfies Record<string, keyof paths>` keeps a typo a
 * compile error rather than a 404 at runtime.
 */
export const ADMIN_PROMOTION_ENDPOINTS = {
  VOUCHERS: '/api/v1/admin/platform-vouchers',
  STATS: '/api/v1/admin/platform-vouchers/stats',
  VOUCHER: '/api/v1/admin/platform-vouchers/{id}',
  ACTIVATION: '/api/v1/admin/platform-vouchers/{id}/activation',
  BUDGET: '/api/v1/admin/platform-voucher-budgets/{month}',
} as const satisfies Record<string, keyof paths>;
