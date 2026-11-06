import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { FINANCE_ENDPOINTS } from '@/features/finance/endpoints';
import { toEscrowRow, toFinanceRefundRow, toFinanceSummary } from '@/features/finance/normalize';
import type {
  EscrowFlow,
  EscrowPage,
  EscrowQuery,
  FinancePeriodRange,
  FinanceRefundPage,
  FinanceSummary,
  RefundQuery,
} from '@/features/finance/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { financeKeys } from './keys';

/** "Báo cáo 7 ngày gần nhất" of Figma `282:9562`. */
export const ESCROW_FLOW_DAYS = 7;

/**
 * The overview's figures for the period and the period just before it.
 * `keepPreviousData`: switching the period keeps the old figures on screen
 * until the new ones land.
 */
export function useFinanceSummary(
  range: FinancePeriodRange,
): UseQueryResult<FinanceSummary, ApiError> {
  return useQuery<FinanceSummary, ApiError>({
    queryKey: financeKeys.summary(range),
    queryFn: async () =>
      toFinanceSummary(
        await apiClient.get(FINANCE_ENDPOINTS.SUMMARY, {
          params: { from: range.from, to: range.to },
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** Seven dense days, server-side: the chart does not depend on the period. */
export function useEscrowFlow(): UseQueryResult<EscrowFlow, ApiError> {
  return useQuery<EscrowFlow, ApiError>({
    queryKey: financeKeys.escrowFlow(ESCROW_FLOW_DAYS),
    queryFn: async () =>
      apiClient.get(FINANCE_ENDPOINTS.ESCROW_FLOW, { params: { days: ESCROW_FLOW_DAYS } }),
  });
}

/** `getEnvelope`, not `get`: `meta` carries the pager. */
export function useEscrowList(query: EscrowQuery): UseQueryResult<EscrowPage, ApiError> {
  return useQuery<EscrowPage, ApiError>({
    queryKey: financeKeys.escrow(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(FINANCE_ENDPOINTS.ESCROW, {
        params: {
          page: query.page,
          limit: query.limit,
          ...(query.q === undefined ? {} : { q: query.q }),
          ...(query.escrowStatus === undefined ? {} : { escrowStatus: query.escrowStatus }),
        },
      });
      return { items: envelope.data.map(toEscrowRow), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function useFinanceRefunds(query: RefundQuery): UseQueryResult<FinanceRefundPage, ApiError> {
  return useQuery<FinanceRefundPage, ApiError>({
    queryKey: financeKeys.refunds(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(FINANCE_ENDPOINTS.REFUNDS, {
        params: {
          page: query.page,
          limit: query.limit,
          ...(query.q === undefined ? {} : { q: query.q }),
          ...(query.reason === undefined ? {} : { reason: query.reason }),
          ...(query.status === undefined ? {} : { status: query.status }),
        },
      });
      return { items: envelope.data.map(toFinanceRefundRow), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}
