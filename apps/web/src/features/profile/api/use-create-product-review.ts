import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { components } from '@repo/api-contract';

import { apiClient, type ApiError } from '@/lib/http/client';

export type CreateProductReviewInput = components['schemas']['CreateProductReviewDto'] & {
  productId: string;
};

export interface ReviewResponse {
  id: string;
  productId: string;
  rating: number;
  content: string;
  isVerifiedPurchase: boolean;
  status: string;
}

export function useCreateProductReview(): UseMutationResult<
  ReviewResponse,
  ApiError,
  CreateProductReviewInput
> {
  const queryClient = useQueryClient();

  return useMutation<ReviewResponse, ApiError, CreateProductReviewInput>({
    mutationFn: ({ productId, ...body }) =>
      apiClient.post('/api/v1/products/{productId}/reviews', body, {
        params: { productId },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['user-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['product-reviews'] });
      void queryClient.invalidateQueries({ queryKey: ['order-detail'] });
    },
  });
}
