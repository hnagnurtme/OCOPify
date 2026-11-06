import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { DISPUTE_ENDPOINTS } from '@/features/disputes/endpoints';
import type { RtoList, RtoQuery } from '@/features/disputes/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { disputeKeys } from './keys';

/** Return shipments to assess (`GET disputes/returns`), one page at a time. */
export function useRtoAssessments(query: RtoQuery): UseQueryResult<RtoList, ApiError> {
  return useQuery<RtoList, ApiError>({
    queryKey: disputeKeys.returns(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(DISPUTE_ENDPOINTS.RETURNS, {
        params: {
          page: query.page,
          limit: query.limit,
          status: query.status,
          ...(query.q === undefined || query.q === '' ? {} : { q: query.q }),
        },
      });
      return { items: envelope.data, meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}
