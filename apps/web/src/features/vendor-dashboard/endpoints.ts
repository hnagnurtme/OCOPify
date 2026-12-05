import type { paths } from '@repo/api-contract';

export const VENDOR_DASHBOARD_ENDPOINTS = {
  INSIGHTS_OVERVIEW: '/api/v1/vendor/insights/overview',
  ADMIN_INSIGHTS_OVERVIEW: '/api/v1/admin/vendors/{vendorId}/insights/overview',
} as const satisfies Record<string, keyof paths>;
