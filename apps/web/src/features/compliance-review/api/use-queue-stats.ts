import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { operations } from '@repo/api-contract';

import { apiClient, type ApiError } from '@/lib/http/client';

import { complianceKeys } from './keys';

type Data<T> = T extends { content: { 'application/json': { data: infer D } } } ? D : never;

export type QueueStats = Data<
  operations['AdminVendorApplicationsController_getQueueStats_v1']['responses'][200]
>;

/**
 * The three numbers above the queue.
 *
 * Counted by the server over every hồ sơ, not derived from the page on screen:
 * "2 quá hạn" has to mean two in the system, and a KPI computed from the
 * twenty rows a reviewer happens to be looking at would say something else on
 * page two.
 */
export function useQueueStats(): UseQueryResult<QueueStats, ApiError> {
  return useQuery<QueueStats, ApiError>({
    queryKey: [...complianceKeys.all, 'stats'] as const,
    queryFn: () => apiClient.get('/api/v1/admin/vendor-applications/stats'),
    // The clock moves: a tile that says "còn 1 giờ" an hour after it was
    // fetched is worse than no tile.
    staleTime: 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });
}
