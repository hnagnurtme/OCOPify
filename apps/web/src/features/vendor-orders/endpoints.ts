import type { paths } from '@repo/api-contract';

/**
 * Every path the shop's order desk talks to.
 *
 * `satisfies Record<string, keyof paths>` is what keeps a typo here a compile
 * error rather than a 404 at runtime — the same guard
 * `features/vendor-ops/endpoints.ts` uses.
 */
export const VENDOR_ORDERS_ENDPOINTS = {
  ORDERS: '/api/v1/vendor/orders',
  ORDER_STATS: '/api/v1/vendor/orders/stats',
  ORDER: '/api/v1/vendor/orders/{subOrderCode}',
  /** Read-only twins for a platform admin looking at one shop (DR-0051). */
  ADMIN_ORDERS: '/api/v1/admin/vendors/{vendorId}/orders',
  ADMIN_ORDER_STATS: '/api/v1/admin/vendors/{vendorId}/orders/stats',
  ORDER_CONFIRMATION: '/api/v1/vendor/orders/{subOrderCode}/confirmation',
  ORDER_PACKING: '/api/v1/vendor/orders/{subOrderCode}/packing',
  ORDER_HANDOVER: '/api/v1/vendor/orders/{subOrderCode}/handover',
  ORDER_CANCEL_REVIEW: '/api/v1/vendor/orders/{subOrderCode}/cancel-review',
  ORDER_RETURN_RECEIPT: '/api/v1/vendor/orders/{subOrderCode}/return-receipt',
} as const satisfies Record<string, keyof paths>;
