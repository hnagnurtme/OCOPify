import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { DISPUTE_ENDPOINTS } from '@/features/disputes/endpoints';
import type { DisputeCase } from '@/features/disputes/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { disputeKeys } from './keys';

/** One case in any status, for `/disputes/cases/:caseId`. */
export function useDisputeCase(id: string): UseQueryResult<DisputeCase, ApiError> {
  return useQuery<DisputeCase, ApiError>({
    queryKey: disputeKeys.case(id),
    queryFn: async () => apiClient.get(DISPUTE_ENDPOINTS.CASE, { params: { id } }),
  });
}
