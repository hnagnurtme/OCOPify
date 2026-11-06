import type { paths } from '@repo/api-contract';

/**
 * `/admin/reviews` talks to `admin/reviews` and nothing else (plan/09 §3.6).
 * `satisfies Record<string, keyof paths>` keeps a typo a compile error rather
 * than a 404 at runtime.
 */
export const ADMIN_REVIEW_ENDPOINTS = {
  REVIEWS: '/api/v1/admin/reviews',
  STATS: '/api/v1/admin/reviews/stats',
  HIDING: '/api/v1/admin/reviews/{id}/hiding',
} as const satisfies Record<string, keyof paths>;
