import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_OPERATIONS_ENDPOINTS } from '@/features/admin-operations/endpoints';
import { toVendorOperationRow } from '@/features/admin-operations/normalize';
import type {
  VendorOperationsPage,
  VendorOperationsQuery,
  VendorOperationsStats,
} from '@/features/admin-operations/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminOperationsKeys } from './keys';

/**
 * One row per shop over the last 30 days. `windowDays` is not sent: the API's
 * default is the 30-day cycle the page header names, and the page reads the
 * window and thresholds back out of `meta` rather than restating them
 * (plan/09 §3.3).
 *
 * `getEnvelope`, not `get`: `meta` carries the pager and the thresholds.
 */
export function useVendorOperations(
  query: VendorOperationsQuery,
): UseQueryResult<VendorOperationsPage, ApiError> {
  return useQuery<VendorOperationsPage, ApiError>({
    queryKey: adminOperationsKeys.vendorOperations.list(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(ADMIN_OPERATIONS_ENDPOINTS.VENDOR_OPERATIONS, {
        params: {
          page: query.page,
          limit: query.limit,
          ...(query.level === undefined ? {} : { level: query.level }),
          ...(query.q === undefined || query.q === '' ? {} : { q: query.q }),
        },
      });
      return { items: envelope.data.map(toVendorOperationRow), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

/** Shops counted by discipline level over every shop, not the page on screen. */
export function useVendorOperationsStats(): UseQueryResult<VendorOperationsStats, ApiError> {
  return useQuery<VendorOperationsStats, ApiError>({
    queryKey: adminOperationsKeys.vendorOperations.stats(),
    queryFn: () => apiClient.get(ADMIN_OPERATIONS_ENDPOINTS.VENDOR_OPERATIONS_STATS),
  });
}
