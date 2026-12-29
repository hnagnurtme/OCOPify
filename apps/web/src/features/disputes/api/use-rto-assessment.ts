import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { DISPUTE_ENDPOINTS } from '@/features/disputes/endpoints';
import type { RtoAssessment } from '@/features/disputes/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { disputeKeys } from './keys';

/** One returned parcel in any status, for `/disputes/returns/:parcelId`. */
export function useRtoAssessment(id: string): UseQueryResult<RtoAssessment, ApiError> {
  return useQuery<RtoAssessment, ApiError>({
    queryKey: disputeKeys.return(id),
    queryFn: async () => apiClient.get(DISPUTE_ENDPOINTS.RETURN, { params: { id } }),
  });
}
