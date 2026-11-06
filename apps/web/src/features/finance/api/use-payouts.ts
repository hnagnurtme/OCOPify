import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { FINANCE_ENDPOINTS } from '@/features/finance/endpoints';
import {
  toPayoutBatch,
  toPayoutDetail,
  toPayoutStatement,
  type FinanceFile,
  type PayoutBatch,
  type PayoutBatchDetail,
  type PayoutBatchStatus,
  type PayoutStatement,
} from '@/features/finance/model';
import type { PageMeta } from '@/features/finance/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { financeKeys } from './keys';

/* Step 4c — "Đối soát & Chi trả" (DR-0045 §7). */

export interface PayoutBatchQuery {
  page: number;
  limit: number;
  status?: PayoutBatchStatus;
}

export function usePayoutBatches(
  query: PayoutBatchQuery,
): UseQueryResult<{ items: PayoutBatch[]; meta: PageMeta }, ApiError> {
  return useQuery({
    queryKey: financeKeys.payoutBatches(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(FINANCE_ENDPOINTS.PAYOUT_BATCHES, {
        params: { ...query },
      });
      return { items: envelope.data.map(toPayoutBatch), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function usePayoutBatch(id: string | null): UseQueryResult<PayoutBatchDetail, ApiError> {
  return useQuery({
    queryKey: financeKeys.payoutBatch(id ?? ''),
    queryFn: async () =>
      toPayoutDetail(
        await apiClient.get(FINANCE_ENDPOINTS.PAYOUT_BATCH, { params: { id: id ?? '' } }),
      ),
    enabled: id !== null,
  });
}

export function usePayoutStatement(
  batchId: string,
  itemId: string | null,
): UseQueryResult<PayoutStatement, ApiError> {
  return useQuery({
    queryKey: financeKeys.payoutStatement(batchId, itemId ?? ''),
    queryFn: async () =>
      toPayoutStatement(
        await apiClient.get(FINANCE_ENDPOINTS.PAYOUT_STATEMENT, {
          params: { id: batchId, itemId: itemId ?? '' },
        }),
      ),
    enabled: itemId !== null,
  });
}

function useInvalidate(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: financeKeys.all });
  };
}

export function useCreatePayoutBatch(): UseMutationResult<
  PayoutBatchDetail,
  ApiError,
  { periodStart: string; periodEnd: string; note?: string }
> {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (body) =>
      toPayoutDetail(await apiClient.post(FINANCE_ENDPOINTS.PAYOUT_BATCHES, body)),
    onSuccess: invalidate,
  });
}

export function useLockPayoutBatch(): UseMutationResult<PayoutBatchDetail, ApiError, string> {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (id) =>
      toPayoutDetail(
        await apiClient.post(FINANCE_ENDPOINTS.PAYOUT_LOCK, undefined, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

export interface PayoutApprovalVariables {
  batchId: string;
  itemIds: string[];
  decision: 'APPROVE' | 'HOLD';
  note?: string;
}

export function usePayoutApproval(): UseMutationResult<
  PayoutBatchDetail,
  ApiError,
  PayoutApprovalVariables
> {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ batchId, itemIds, decision, note }) =>
      toPayoutDetail(
        await apiClient.post(
          FINANCE_ENDPOINTS.PAYOUT_APPROVAL,
          { itemIds, decision, ...(note === undefined || note === '' ? {} : { note }) },
          { params: { id: batchId } },
        ),
      ),
    onSuccess: invalidate,
  });
}

export function useCancelPayoutBatch(): UseMutationResult<
  PayoutBatchDetail,
  ApiError,
  { id: string; note: string }
> {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, note }) =>
      toPayoutDetail(
        await apiClient.post(FINANCE_ENDPOINTS.PAYOUT_CANCELLATION, { note }, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

/** Fetches a generated sheet; the caller saves it (`saveFinanceFile`). */
export function useExportPayout(): UseMutationResult<
  FinanceFile,
  ApiError,
  { batchId: string; itemId?: string }
> {
  return useMutation({
    mutationFn: async ({ batchId, itemId }) =>
      itemId === undefined
        ? apiClient.get(FINANCE_ENDPOINTS.PAYOUT_EXPORT, { params: { id: batchId } })
        : apiClient.get(FINANCE_ENDPOINTS.PAYOUT_STATEMENT_EXPORT, {
            params: { id: batchId, itemId },
          }),
  });
}
