import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { VENDOR_CATALOG_ENDPOINTS } from '@/features/vendor-catalog/endpoints';
import { apiClient, ApiError } from '@/lib/http/client';

import { vendorCatalogKeys } from './keys';

/** One cell of the stock table, as edited but not yet sent. */
export interface StockDraft {
  stockQuantity: number;
  /** The variant's own flag. The column shows its inverse, "Tạm hết hàng". */
  isActive: boolean;
}

export interface StockSaveOutcome {
  variantId: string;
  /** The problem detail for this one row, or `null` when it saved. */
  error: ApiError | null;
}

/**
 * Save a batch of stock edits: one `PATCH .../stock` per variant, in parallel
 * (DR-0012 Q14 — there is no batch endpoint in v1).
 *
 * `allSettled`, deliberately, not `all`. `Promise.all` rejects on the first
 * failure and abandons the rest, so a cooperative that edited five rows and got
 * one 409 would lose all five. Here each row answers for itself: the caller
 * keeps the failed cell on screen with its edited value and its error, and
 * drops the ones that landed (`plan/02-vendor-catalog.md` §5.3).
 *
 * One `invalidate` on the whole key at the end rather than per row: the rows
 * move between tabs when stock reaches zero, so a narrower invalidation would
 * leave the tab counts disagreeing with the table under them.
 */
export function useSaveStockBatch(): UseMutationResult<
  StockSaveOutcome[],
  Error,
  ReadonlyMap<string, StockDraft>
> {
  const queryClient = useQueryClient();

  return useMutation<StockSaveOutcome[], Error, ReadonlyMap<string, StockDraft>>({
    mutationFn: async (drafts) => {
      const entries = [...drafts.entries()];

      const settled = await Promise.allSettled(
        entries.map(([variantId, draft]) =>
          apiClient.patch(
            VENDOR_CATALOG_ENDPOINTS.VARIANT_STOCK,
            { stockQuantity: draft.stockQuantity, isActive: draft.isActive },
            { params: { id: variantId } },
          ),
        ),
      );

      return entries.map(([variantId], index) => {
        const result = settled[index];
        if (result === undefined || result.status === 'fulfilled') {
          return { variantId, error: null };
        }
        return {
          variantId,
          error:
            result.reason instanceof ApiError
              ? result.reason
              : new ApiError('UNKNOWN', { status: 0, code: 'UNKNOWN' }),
        };
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: vendorCatalogKeys.all });
    },
  });
}
