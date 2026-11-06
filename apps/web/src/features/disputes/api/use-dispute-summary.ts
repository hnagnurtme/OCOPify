import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { DISPUTE_ENDPOINTS } from '@/features/disputes/endpoints';
import type { DisputeSummary } from '@/features/disputes/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { disputeKeys } from './keys';

/** The overview numbers: "now" and the start of today, no period (DR-0046 §2). */
export function useDisputeSummary(): UseQueryResult<DisputeSummary, ApiError> {
  return useQuery<DisputeSummary, ApiError>({
    queryKey: disputeKeys.summary(),
    queryFn: async () => apiClient.get(DISPUTE_ENDPOINTS.SUMMARY),
  });
}
