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
  toTaxIssue,
  toTaxReportRow,
  toTaxVendorDetail,
  type FinanceFile,
  type TaxIssue,
  type TaxIssueField,
  type TaxIssueStatus,
  type TaxReport,
  type TaxReportRow,
  type TaxValidationRun,
  type TaxVendorDetail,
} from '@/features/finance/model';
import type { PageMeta } from '@/features/finance/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { financeKeys } from './keys';

/* Step 4e — "Kê khai thuế" (DR-0045 §8). */

export interface TaxReportQuery {
  quarter: string;
  page: number;
  limit: number;
  q?: string;
}

export function useTaxReport(
  query: TaxReportQuery,
): UseQueryResult<{ items: TaxReportRow[]; meta: PageMeta }, ApiError> {
  return useQuery({
    queryKey: financeKeys.taxReport(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(FINANCE_ENDPOINTS.TAX_REPORTS, {
        params: { ...query },
      });
      return { items: envelope.data.map(toTaxReportRow), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function useTaxSummary(quarter: string): UseQueryResult<TaxReport, ApiError> {
  return useQuery({
    queryKey: financeKeys.taxSummary(quarter),
    queryFn: async () => apiClient.get(FINANCE_ENDPOINTS.TAX_SUMMARY, { params: { quarter } }),
  });
}

export function useTaxVendor(
  vendorId: string | null,
  quarter: string,
): UseQueryResult<TaxVendorDetail, ApiError> {
  return useQuery({
    queryKey: financeKeys.taxVendor(vendorId ?? '', quarter),
    queryFn: async () =>
      toTaxVendorDetail(
        await apiClient.get(FINANCE_ENDPOINTS.TAX_VENDOR, {
          params: { vendorId: vendorId ?? '', quarter },
        }),
      ),
    enabled: vendorId !== null,
  });
}

export interface TaxIssueQuery {
  quarter: string;
  page: number;
  limit: number;
  status?: TaxIssueStatus;
  field?: TaxIssueField;
}

export function useTaxIssues(
  query: TaxIssueQuery,
): UseQueryResult<{ items: TaxIssue[]; meta: PageMeta }, ApiError> {
  return useQuery({
    queryKey: financeKeys.taxIssues(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(FINANCE_ENDPOINTS.TAX_ISSUES, {
        params: { ...query },
      });
      return { items: envelope.data.map(toTaxIssue), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

function useInvalidate(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: financeKeys.all });
  };
}

export function useRunTaxValidation(): UseMutationResult<TaxValidationRun, ApiError, string> {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (quarter) => apiClient.post(FINANCE_ENDPOINTS.TAX_VALIDATIONS, { quarter }),
    onSuccess: invalidate,
  });
}

export function useResolveTaxIssue(): UseMutationResult<
  TaxIssue,
  ApiError,
  { id: string; status: 'RESOLVED' | 'IGNORED'; note?: string }
> {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, status, note }) =>
      toTaxIssue(
        await apiClient.post(
          FINANCE_ENDPOINTS.TAX_ISSUE_RESOLUTION,
          { status, ...(note === undefined || note === '' ? {} : { note }) },
          { params: { id } },
        ),
      ),
    onSuccess: invalidate,
  });
}

/** Q54: Excel only; the XML choice stays disabled. TODO(tax-xml-format) */
export function useCreateTaxExport(): UseMutationResult<FinanceFile, ApiError, string> {
  return useMutation({
    mutationFn: async (quarter) =>
      apiClient.post(FINANCE_ENDPOINTS.TAX_EXPORTS, { quarter, format: 'EXCEL' }),
  });
}
