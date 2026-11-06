import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_VENDOR_ENDPOINTS } from '@/features/admin-vendors/endpoints';
import type { ProvinceSummary } from '@/features/admin-vendors/types';
import { apiClient, type ApiError } from '@/lib/http/client';

/** An hour: the province list changes by decree, not by the minute. */
const STALE_TIME = 60 * 60 * 1000;

/**
 * The detail response carries a province *code* in `location`, while the
 * profile PATCH wants the province *id*, so the id is found here by code.
 */
export function useProvinces(): UseQueryResult<ProvinceSummary[], ApiError> {
  return useQuery<ProvinceSummary[], ApiError>({
    queryKey: ['provinces', 'admin-vendors'],
    queryFn: async () => {
      const data: ProvinceSummary[] = await apiClient.get(ADMIN_VENDOR_ENDPOINTS.PROVINCES);
      return data;
    },
    staleTime: STALE_TIME,
  });
}
