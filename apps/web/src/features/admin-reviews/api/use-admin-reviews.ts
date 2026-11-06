import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_REVIEW_ENDPOINTS } from '@/features/admin-reviews/endpoints';
import { toAdminReview, toAdminReviewStats } from '@/features/admin-reviews/normalize';
import type {
  AdminReviewList,
  AdminReviewListParams,
  AdminReviewQuery,
  AdminReviewStats,
} from '@/features/admin-reviews/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminReviewKeys } from './keys';

/**
 * Every shop's reviews, one page at a time.
 *
 * `getEnvelope`, not `get`: `meta` is a sibling of `data` and carries the page
 * count. `keepPreviousData` keeps the list on screen while a filter changes.
 */
export function useAdminReviews(
  query: AdminReviewQuery,
): UseQueryResult<AdminReviewList, ApiError> {
  return useQuery<AdminReviewList, ApiError>({
    queryKey: adminReviewKeys.list(query),
    queryFn: async () => {
      const params: AdminReviewListParams = {
        page: query.page,
        limit: query.limit,
        ...(query.status === undefined ? {} : { status: query.status }),
        ...(query.rating === undefined ? {} : { rating: query.rating }),
        ...(query.vendorId === undefined ? {} : { vendorId: query.vendorId }),
        ...(query.q === undefined || query.q === '' ? {} : { q: query.q }),
      };
      const envelope = await apiClient.getEnvelope(ADMIN_REVIEW_ENDPOINTS.REVIEWS, { params });
      return { items: envelope.data.map(toAdminReview), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

/** The "Chỉ số đánh giá" tiles. */
export function useAdminReviewStats(): UseQueryResult<AdminReviewStats, ApiError> {
  return useQuery<AdminReviewStats, ApiError>({
    queryKey: adminReviewKeys.stats(),
    queryFn: async () => toAdminReviewStats(await apiClient.get(ADMIN_REVIEW_ENDPOINTS.STATS)),
  });
}
