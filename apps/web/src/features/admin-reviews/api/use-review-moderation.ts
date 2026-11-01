import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { ADMIN_REVIEW_ENDPOINTS } from '@/features/admin-reviews/endpoints';
import { toAdminReview } from '@/features/admin-reviews/normalize';
import type { AdminReview } from '@/features/admin-reviews/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminReviewKeys } from './keys';

function useInvalidateAdminReviews(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminReviewKeys.all });
  };
}

export interface HideReviewVariables {
  id: string;
  reason: string;
}

/** "Ẩn đánh giá": `POST …/hiding` with the reason the server requires (Q38). */
export function useHideReview(): UseMutationResult<AdminReview, ApiError, HideReviewVariables> {
  const invalidate = useInvalidateAdminReviews();

  return useMutation<AdminReview, ApiError, HideReviewVariables>({
    mutationFn: async ({ id, reason }) =>
      toAdminReview(
        await apiClient.post(ADMIN_REVIEW_ENDPOINTS.HIDING, { reason }, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

/** "Hiện lại": `DELETE …/hiding`, idempotent on the server. */
export function useUnhideReview(): UseMutationResult<AdminReview, ApiError, string> {
  const invalidate = useInvalidateAdminReviews();

  return useMutation<AdminReview, ApiError, string>({
    mutationFn: async (id) =>
      toAdminReview(await apiClient.delete(ADMIN_REVIEW_ENDPOINTS.HIDING, { params: { id } })),
    onSuccess: invalidate,
  });
}
