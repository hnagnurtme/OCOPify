import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { VENDOR_CATALOG_ENDPOINTS } from '@/features/vendor-catalog/endpoints';
import { apiClient, ApiError } from '@/lib/http/client';

import { vendorCatalogKeys } from './keys';

/** What a lot action does to each product it is given. */
export type PublicationAction = 'withdraw' | 'submit';

export interface PublicationOutcome {
  productId: string;
  /** The problem detail for this one product, or `null` when it worked. */
  error: ApiError | null;
}

export interface PublicationBatch {
  action: PublicationAction;
  productIds: readonly string[];
}

/**
 * Turn several products on or off in one gesture.
 *
 * n requests in parallel, not a batch endpoint: DR-0012 Q14 settled that shape
 * for exactly this situation, and the reason is visible here — one product in
 * the wrong state must not drag the rest down, and a batch endpoint would have
 * to invent a per-element error shape to avoid it.
 *
 * `allSettled`, not `all`: `Promise.all` abandons the remaining requests at
 * the first rejection, so a cooperative that selected six rows and hit one 409
 * would see five untouched products and no explanation.
 *
 * A vendor owns exactly two publication transitions (DR-0012 Q9, Q17):
 * `DRAFT → PENDING_REVIEW` ("Gửi duyệt") and `PUBLISHED → DRAFT` ("Tạm ẩn").
 * Publishing stays the platform's act, so there is no third action here.
 */
export function usePublicationBatch(): UseMutationResult<
  PublicationOutcome[],
  Error,
  PublicationBatch
> {
  const queryClient = useQueryClient();

  return useMutation<PublicationOutcome[], Error, PublicationBatch>({
    mutationFn: async ({ action, productIds }) => {
      const settled = await Promise.allSettled(
        productIds.map(async (id) =>
          action === 'withdraw'
            ? apiClient.delete(VENDOR_CATALOG_ENDPOINTS.PUBLICATION, { params: { id } })
            : apiClient.post(VENDOR_CATALOG_ENDPOINTS.SUBMISSION, undefined, { params: { id } }),
        ),
      );

      return productIds.map((productId, index) => {
        const result = settled[index];
        if (result === undefined || result.status === 'fulfilled') {
          return { productId, error: null };
        }
        return {
          productId,
          error:
            result.reason instanceof ApiError
              ? result.reason
              : new ApiError('UNKNOWN', { status: 0, code: 'UNKNOWN' }),
        };
      });
    },
    // One invalidation at the end: the rows move between tabs as their status
    // changes, so a narrower one would leave the tab counts disagreeing with
    // the table under them.
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: vendorCatalogKeys.all });
    },
  });
}
