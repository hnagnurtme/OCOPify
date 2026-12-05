import type { paths } from '@repo/api-contract';

/**
 * The paths "Tổng quan" reads, and nothing else: the whole screen is read-only
 * (`plan/09-platform-admin.md` §3.1, §5).
 *
 * The last four belong to other modules. They are restated here, with this
 * feature's own hooks, instead of importing `admin-products`, `compliance-review`
 * or `vendor-ops` (plan §3.1: no barrel of another lane is opened for a count).
 *
 * `satisfies Record<string, keyof paths>` keeps a typo a compile error.
 */
export const ADMIN_DASHBOARD_ENDPOINTS = {
  SUMMARY: '/api/v1/admin/dashboard/summary',
  REVENUE_SERIES: '/api/v1/admin/dashboard/revenue-series',
  ANALYTICS: '/api/v1/admin/dashboard/analytics',
  VENDOR_OPERATIONS_STATS: '/api/v1/admin/vendor-operations/stats',
  PRODUCTS: '/api/v1/admin/products',
  VENDOR_APPLICATION_STATS: '/api/v1/admin/vendor-applications/stats',
  VENDOR_CERTIFICATIONS: '/api/v1/admin/vendor-certifications',
} as const satisfies Record<string, keyof paths>;

/**
 * Where each queue row leads. Plain strings, never an import of the target
 * feature (plan §5). `/admin/products` opens on its "pending" tab already.
 */
export const ADMIN_DASHBOARD_LINKS = {
  PENDING_PRODUCTS: '/admin/products?tab=pending',
  VIOLATING_VENDORS: '/admin/operations?level=VIOLATION',
  VENDOR_APPLICATIONS: '/compliance/applications',
  VENDOR_CERTIFICATIONS: '/compliance/certifications?tab=facility',
} as const;
