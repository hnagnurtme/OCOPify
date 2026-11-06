import type { AdminReviewQuery } from '@/features/admin-reviews/types';

/**
 * Query keys as a factory (rule 04 §D3). Every write invalidates `all`: hiding
 * a review moves it between status filters *and* changes the hidden count on
 * the tiles, so a narrower invalidation leaves one of the two stale.
 */
export const adminReviewKeys = {
  all: ['admin-reviews'] as const,
  list: (query: AdminReviewQuery) => [...adminReviewKeys.all, 'list', query] as const,
  stats: () => [...adminReviewKeys.all, 'stats'] as const,
} as const;
