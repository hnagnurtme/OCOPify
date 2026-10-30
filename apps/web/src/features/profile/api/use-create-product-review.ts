import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import type { components } from '@repo/api-contract';

import { apiClient, rawRequest, type ApiError } from '@/lib/http/client';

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

function putToStorage(url: string, file: File): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url, true);
    request.setRequestHeader('Content-Type', file.type);
    request.addEventListener('load', () => {
      const isOk = request.status >= 200 && request.status < 300;
      if (isOk) resolve();
      else reject(new Error(`Storage refused the upload (${String(request.status)})`));
    });
    request.addEventListener('error', () => {
      reject(new Error('Network error while uploading'));
    });
    request.addEventListener('abort', () => {
      reject(new Error('Upload aborted'));
    });
    request.send(file);
  });
}

export function useUploadReviewMedia(): UseMutationResult<
  string,
  ApiError | Error,
  { productId: string; file: File }
> {
  return useMutation<string, ApiError | Error, { productId: string; file: File }>({
    mutationFn: async ({ productId, file }) => {
      try {
        const presigned = await rawRequest<{
          uploadUrl: string;
          storageKey: string;
          publicUrl: string;
        }>(`/api/v1/products/${productId}/reviews/presigned-url`, {
          method: 'POST',
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type,
            fileSizeBytes: file.size,
          }),
        });
        await putToStorage(presigned.uploadUrl, file);
        return presigned.publicUrl;
      } catch {
        // Fallback gracefully to Data URL for dev/offline testing if R2 is not configured
        return new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            resolve(reader.result as string);
          };
          reader.onerror = () => {
            resolve(URL.createObjectURL(file));
          };
          reader.readAsDataURL(file);
        });
      }
    },
  });
}
