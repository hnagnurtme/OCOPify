import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useCallback } from 'react';

import { VENDOR_OPS_ENDPOINTS } from '@/features/vendor-ops/endpoints';
import { toReview } from '@/features/vendor-ops/normalize';
import type {
  ReviewReplyFilter,
  VendorReview,
  VendorReviewList,
} from '@/features/vendor-ops/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorOpsKeys } from './keys';

export interface VendorReviewQuery {
  page: number;
  limit: number;
  replyFilter: ReviewReplyFilter;
}

function hasReplyParam(filter: ReviewReplyFilter): Record<string, string> {
  if (filter === 'answered') return { hasReply: 'true' };
  if (filter === 'unanswered') return { hasReply: 'false' };
  return {};
}

export function useVendorReviews(
  query: VendorReviewQuery,
): UseQueryResult<VendorReviewList, ApiError> {
  return useQuery<VendorReviewList, ApiError>({
    queryKey: vendorOpsKeys.reviewList({ ...query }),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(VENDOR_OPS_ENDPOINTS.REVIEWS, {
        params: {
          page: query.page,
          limit: query.limit,
          ...hasReplyParam(query.replyFilter),
        },
      });

      return { items: envelope.data.map(toReview), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

function useInvalidateReviews(): () => Promise<void> {
  const queryClient = useQueryClient();

  return useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: vendorOpsKeys.reviews });
  }, [queryClient]);
}

/**
 * One idempotent operation behind one `PUT`: writing a reply and editing it
 * are the same act, and the server writes exactly two columns either way
 * (plan/06 §4.2).
 */
export function useReplyToReview(): UseMutationResult<
  VendorReview,
  ApiError,
  { id: string; body: string }
> {
  const invalidate = useInvalidateReviews();

  return useMutation<VendorReview, ApiError, { id: string; body: string }>({
    mutationFn: async ({ id, body }) =>
      toReview(
        await apiClient.put(VENDOR_OPS_ENDPOINTS.REVIEW_REPLY, { body }, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

export function useRemoveReviewReply(): UseMutationResult<VendorReview, ApiError, string> {
  const invalidate = useInvalidateReviews();

  return useMutation<VendorReview, ApiError, string>({
    mutationFn: async (id) =>
      toReview(await apiClient.delete(VENDOR_OPS_ENDPOINTS.REVIEW_REPLY, { params: { id } })),
    onSuccess: invalidate,
  });
}
