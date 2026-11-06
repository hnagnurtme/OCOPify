import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { operations } from '@repo/api-contract';

import { apiClient, type ApiError } from '@/lib/http/client';

import { complianceKeys } from './keys';

type Data<T> = T extends { content: { 'application/json': { data: infer D } } } ? D : never;

export type ComplianceSummary = Data<
  operations['ComplianceSummaryController_getSummary_v1']['responses'][200]
>;

/**
 * Everything the desk's "Tổng quan" shows, in one call (DR-0044 §2): one
 * loading state and one error state for the whole page.
 */
export function useComplianceSummary(): UseQueryResult<ComplianceSummary, ApiError> {
  return useQuery<ComplianceSummary, ApiError>({
    queryKey: complianceKeys.summary(),
    queryFn: () => apiClient.get('/api/v1/compliance/summary'),
    // Overdue hours move with the clock; a minute is close enough for a tile.
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
}
