import { useQueries } from '@tanstack/react-query';

import { ADMIN_VENDOR_ENDPOINTS } from '@/features/admin-vendors/endpoints';
import {
  VENDOR_OPERATIONAL_STATUSES,
  type VendorOperationalStatus,
} from '@/features/admin-vendors/types';
import { apiClient } from '@/lib/http/client';

import { adminVendorKeys } from './keys';

export type VendorCounts = Record<
  VendorOperationalStatus,
  { total: number | undefined; isPending: boolean; isError: boolean }
>;

/**
 * The three tiles, as three `limit=1` queries that read `meta.total`.
 *
 * There is no `GET /admin/vendors/stats`, so this is three round-trips where
 * one endpoint would do (plan/03 §2.4). Fine for three tiles; a fourth is the
 * moment to ask the backend for a stats endpoint. Named `counts`, not `stats`:
 * that name would promise an endpoint that does not exist.
 */
export function useVendorCounts(): VendorCounts {
  const results = useQueries({
    queries: VENDOR_OPERATIONAL_STATUSES.map((status) => ({
      queryKey: [...adminVendorKeys.counts(), status],
      queryFn: async (): Promise<number> => {
        const envelope = await apiClient.getEnvelope(ADMIN_VENDOR_ENDPOINTS.LIST, {
          params: { operationalStatus: status, limit: 1 },
        });
        return envelope.meta.total;
      },
    })),
  });

  const entry = (status: VendorOperationalStatus): VendorCounts[VendorOperationalStatus] => {
    const result = results[VENDOR_OPERATIONAL_STATUSES.indexOf(status)];
    return {
      total: result?.data,
      isPending: result?.isPending ?? true,
      isError: result?.isError ?? false,
    };
  };

  return {
    ONBOARDING: entry('ONBOARDING'),
    READY_FOR_SALE: entry('READY_FOR_SALE'),
    OFFLINE: entry('OFFLINE'),
  };
}
