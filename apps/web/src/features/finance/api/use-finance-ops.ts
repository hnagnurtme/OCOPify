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
  toRtoCharge,
  toShippingAdjustment,
  type RtoCharge,
  type ShippingAdjustment,
  type ShippingAdjustmentStatus,
} from '@/features/finance/model';
import { toEscrowRow, toFinanceRefundRow } from '@/features/finance/normalize';
import type { EscrowRow, FinanceRefundRow, PageMeta, RefundScope } from '@/features/finance/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { financeKeys } from './keys';

/*
 * Escrow freeze (Q50) and step 4d of the finance desk. Every mutation
 * refreshes the whole `finance` cache: a freeze moves the overview's frozen
 * figure, a debt moves nothing visible elsewhere but stays cheap to refetch.
 */

function useInvalidateFinance(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: financeKeys.all });
  };
}

export interface EscrowHoldVariables {
  subOrderId: string;
  action: 'freeze' | 'unfreeze';
  reason: string;
}

export function useEscrowHold(): UseMutationResult<EscrowRow, ApiError, EscrowHoldVariables> {
  const invalidate = useInvalidateFinance();
  return useMutation<EscrowRow, ApiError, EscrowHoldVariables>({
    mutationFn: async ({ subOrderId, action, reason }) =>
      toEscrowRow(
        await apiClient.post(
          action === 'freeze' ? FINANCE_ENDPOINTS.ESCROW_FREEZE : FINANCE_ENDPOINTS.ESCROW_UNFREEZE,
          { reason },
          { params: { subOrderId } },
        ),
      ),
    onSuccess: invalidate,
  });
}

export function useRefundAllocation(): UseMutationResult<
  FinanceRefundRow,
  ApiError,
  { id: string; refundScope: RefundScope }
> {
  const invalidate = useInvalidateFinance();
  return useMutation<FinanceRefundRow, ApiError, { id: string; refundScope: RefundScope }>({
    mutationFn: async ({ id, refundScope }) =>
      toFinanceRefundRow(
        await apiClient.post(
          FINANCE_ENDPOINTS.REFUND_ALLOCATION,
          { refundScope },
          { params: { id } },
        ),
      ),
    onSuccess: invalidate,
  });
}

export interface RtoQuery {
  page: number;
  limit: number;
  q?: string;
  recorded?: 'true' | 'false';
}

export function useRtoCharges(
  query: RtoQuery,
): UseQueryResult<{ items: RtoCharge[]; meta: PageMeta }, ApiError> {
  return useQuery({
    queryKey: financeKeys.rto(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(FINANCE_ENDPOINTS.RTO_CHARGES, {
        params: { ...query },
      });
      return { items: envelope.data.map(toRtoCharge), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function useRecordRtoDebt(): UseMutationResult<RtoCharge, ApiError, string> {
  const invalidate = useInvalidateFinance();
  return useMutation<RtoCharge, ApiError, string>({
    mutationFn: async (shipmentId) =>
      toRtoCharge(
        await apiClient.post(FINANCE_ENDPOINTS.RTO_DEBT, undefined, { params: { shipmentId } }),
      ),
    onSuccess: invalidate,
  });
}

export interface AdjustmentQuery {
  page: number;
  limit: number;
  q?: string;
  status?: ShippingAdjustmentStatus;
}

export function useShippingAdjustments(
  query: AdjustmentQuery,
): UseQueryResult<{ items: ShippingAdjustment[]; meta: PageMeta }, ApiError> {
  return useQuery({
    queryKey: financeKeys.adjustments(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(FINANCE_ENDPOINTS.SHIPPING_ADJUSTMENTS, {
        params: { ...query },
      });
      return { items: envelope.data.map(toShippingAdjustment), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export interface CreateAdjustmentVariables {
  shipmentId: string;
  actualWeightGrams: number;
  actualFeeMinor: number;
}

export function useCreateShippingAdjustment(): UseMutationResult<
  ShippingAdjustment,
  ApiError,
  CreateAdjustmentVariables
> {
  const invalidate = useInvalidateFinance();
  return useMutation<ShippingAdjustment, ApiError, CreateAdjustmentVariables>({
    mutationFn: async (body) =>
      toShippingAdjustment(await apiClient.post(FINANCE_ENDPOINTS.SHIPPING_ADJUSTMENTS, body)),
    onSuccess: invalidate,
  });
}

export interface AdjustmentActionVariables {
  id: string;
  action: 'deduct' | 'dispute' | 'waive';
  note?: string;
}

export function useShippingAdjustmentAction(): UseMutationResult<
  ShippingAdjustment,
  ApiError,
  AdjustmentActionVariables
> {
  const invalidate = useInvalidateFinance();
  return useMutation<ShippingAdjustment, ApiError, AdjustmentActionVariables>({
    mutationFn: async ({ id, action, note }) => {
      const options = { params: { id } };
      if (action === 'deduct') {
        return toShippingAdjustment(
          await apiClient.post(FINANCE_ENDPOINTS.SHIPPING_DEDUCTION, undefined, options),
        );
      }
      const body = { note: note ?? '' };
      return toShippingAdjustment(
        await apiClient.post(
          action === 'dispute'
            ? FINANCE_ENDPOINTS.SHIPPING_DISPUTE
            : FINANCE_ENDPOINTS.SHIPPING_WAIVER,
          body,
          options,
        ),
      );
    },
    onSuccess: invalidate,
  });
}
