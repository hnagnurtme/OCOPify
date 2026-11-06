import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { DISPUTE_ENDPOINTS } from '@/features/disputes/endpoints';
import type { DisputeCaseList, DisputeCaseQuery } from '@/features/disputes/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { disputeKeys } from './keys';

/**
 * Cases of one status, one page at a time. `getEnvelope`: `meta` is a sibling
 * of `data`. `keepPreviousData` keeps the table on screen while `q` changes.
 */
export function useDisputeCases(
  query: DisputeCaseQuery,
): UseQueryResult<DisputeCaseList, ApiError> {
  return useQuery<DisputeCaseList, ApiError>({
    queryKey: disputeKeys.cases(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(DISPUTE_ENDPOINTS.CASES, {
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
