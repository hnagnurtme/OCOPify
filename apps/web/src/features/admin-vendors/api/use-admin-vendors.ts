import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_VENDOR_ENDPOINTS } from '@/features/admin-vendors/endpoints';
import { toAdminVendor } from '@/features/admin-vendors/normalize';
import type {
  AdminVendor,
  AdminVendorList,
  AdminVendorListParams,
  AdminVendorQuery,
} from '@/features/admin-vendors/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminVendorKeys } from './keys';

/**
 * Translate, do not forward (plan/03 §6.2): the URL says `q`, `status`,
 * `active`, `featured`; the API says `search`, `operationalStatus`, `isActive`,
 * `isFeatured`, and its schema is `.strict()`, so an unknown key is a 400. The
 * two flags travel as the strings `'true'` / `'false'`; "not filtered" is the
 * absence of the key, never an empty string.
 */
export function toListParams(query: AdminVendorQuery): AdminVendorListParams {
  return {
    page: query.page,
    limit: query.limit,
    ...(query.status === undefined ? {} : { operationalStatus: query.status }),
    ...(query.active === undefined ? {} : { isActive: String(query.active) }),
    ...(query.featured === undefined ? {} : { isFeatured: String(query.featured) }),
    ...(query.q === undefined || query.q.trim() === '' ? {} : { search: query.q.trim() }),
  };
}

/**
 * `getEnvelope`, not `get`: `meta` is a sibling of `data` and `get` would drop
 * it. `keepPreviousData` keeps the rows on screen while a filter changes.
 */
export function useAdminVendors(
  query: AdminVendorQuery,
): UseQueryResult<AdminVendorList, ApiError> {
  return useQuery<AdminVendorList, ApiError>({
    queryKey: adminVendorKeys.list(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(ADMIN_VENDOR_ENDPOINTS.LIST, {
        params: { ...toListParams(query) },
      });
      return { items: envelope.data.map(toAdminVendor), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

/**
 * The panel's own query, never the table row: the three actions answer with a
 * fresh detail and a panel read from the row would show stale data until the
 * list refetched.
 */
export function useAdminVendor(id: string | undefined): UseQueryResult<AdminVendor, ApiError> {
  return useQuery<AdminVendor, ApiError>({
    queryKey: adminVendorKeys.detail(id ?? ''),
    queryFn: async () => {
      if (id === undefined) throw new Error('No vendor selected');
      return toAdminVendor(await apiClient.get(ADMIN_VENDOR_ENDPOINTS.DETAIL, { params: { id } }));
    },
    enabled: id !== undefined,
    retry: (count, error) => error.status !== 404 && count < 2,
  });
}
