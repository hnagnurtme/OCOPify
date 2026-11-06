import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_FINANCE_ENDPOINTS } from '@/features/vendor-finance/endpoints';
import { toBankAccount, toPayout } from '@/features/vendor-finance/normalize';
import type {
  FinancePeriod,
  PayoutQuery,
  RevenueGranularity,
  VendorBankAccount,
  VendorFinanceSummary,
  VendorPayoutPage,
  VendorRevenueSeries,
} from '@/features/vendor-finance/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorFinanceKeys } from './keys';

/** `from` and `to` are omitted entirely when absent; the server defaults them. */
function periodParams(period: Partial<FinancePeriod>): Record<string, string> {
  return {
    ...(period.from === undefined ? {} : { from: period.from }),
    ...(period.to === undefined ? {} : { to: period.to }),
  };
}

export function useFinanceSummary(
  period: Partial<FinancePeriod>,
  vendorId?: string,
): UseQueryResult<VendorFinanceSummary, ApiError> {
  return useQuery<VendorFinanceSummary, ApiError>({
    queryKey: vendorFinanceKeys.summaryFor(period, vendorId),
    queryFn: async () =>
      vendorId === undefined
        ? apiClient.get(VENDOR_FINANCE_ENDPOINTS.SUMMARY, { params: periodParams(period) })
        : apiClient.get(VENDOR_FINANCE_ENDPOINTS.ADMIN_SUMMARY, {
            params: { ...periodParams(period), vendorId },
          }),
    placeholderData: keepPreviousData,
  });
}

export function useRevenueSeries(
  period: Partial<FinancePeriod>,
  granularity: RevenueGranularity,
  vendorId?: string,
): UseQueryResult<VendorRevenueSeries, ApiError> {
  return useQuery<VendorRevenueSeries, ApiError>({
    queryKey: vendorFinanceKeys.revenueFor(period, granularity, vendorId),
    queryFn: async () =>
      vendorId === undefined
        ? apiClient.get(VENDOR_FINANCE_ENDPOINTS.REVENUE_SERIES, {
            params: { ...periodParams(period), granularity },
          })
        : apiClient.get(VENDOR_FINANCE_ENDPOINTS.ADMIN_REVENUE_SERIES, {
            params: { ...periodParams(period), granularity, vendorId },
          }),
    placeholderData: keepPreviousData,
  });
}

/**
 * The payout history: one settled sub-order per row.
 *
 * `getEnvelope`, not `get`: `meta` is a sibling of `data` and carries both the
 * page count and the total amount of the whole filtered set, which the card
 * footer prints.
 */
export function useVendorPayouts(query: PayoutQuery): UseQueryResult<VendorPayoutPage, ApiError> {
  return useQuery<VendorPayoutPage, ApiError>({
    queryKey: vendorFinanceKeys.payoutList(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(VENDOR_FINANCE_ENDPOINTS.PAYOUTS, {
        params: {
          page: query.page,
          limit: query.limit,
          ...periodParams(query),
        },
      });

      return { items: envelope.data.map(toPayout), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

/**
 * The payout bank account, read from the onboarding application.
 *
 * `vendor_applications` has no `vendor` branch in its RLS policy, so the
 * finance endpoints cannot return this; the applicant's own record can
 * (`plan/08` §4.2). Display only — changing the account touches the
 * verification flow and is a later wave.
 */
export function useVendorBankAccount(): UseQueryResult<VendorBankAccount, ApiError> {
  return useQuery<VendorBankAccount, ApiError>({
    queryKey: vendorFinanceKeys.bankAccount,
    queryFn: async () => toBankAccount(await apiClient.get(VENDOR_FINANCE_ENDPOINTS.APPLICATION)),
    retry: false,
  });
}
