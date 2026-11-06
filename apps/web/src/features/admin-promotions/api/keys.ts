import type { PlatformVoucherQuery } from '@/features/admin-promotions/types';

/**
 * Query keys as a factory (rule 04 §D3). Every write invalidates `all`: pausing
 * a voucher moves it between state filters *and* changes the running count on
 * the stats tiles, so a narrower invalidation leaves one of the two stale.
 */
export const adminPromotionKeys = {
  all: ['admin-promotions'] as const,
  list: (query: PlatformVoucherQuery) => [...adminPromotionKeys.all, 'list', query] as const,
  stats: (month: string) => [...adminPromotionKeys.all, 'stats', month] as const,
} as const;
