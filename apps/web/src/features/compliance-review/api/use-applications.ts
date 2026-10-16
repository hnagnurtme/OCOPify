import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApplicationStatus } from '@repo/shared-types';

import { ADMIN_APPLICATION_ENDPOINTS } from '@/features/vendor-onboarding';
import type { AdminApplicationList } from '@/features/vendor-onboarding';
import { apiClient, type ApiError } from '@/lib/http/client';

import { complianceKeys } from './keys';

export interface AdminApplicationQuery {
  page: number;
  limit: number;
  status?: ApplicationStatus | undefined;
  search?: string | undefined;
  /** `YYYY-MM-DD`, inclusive at both ends. */
  submittedFrom?: string | undefined;
  submittedTo?: string | undefined;
  overdueOnly?: boolean | undefined;
}

/**
 * The reviewer's queue.
 *
 * `keepPreviousData` so paging and filtering do not blank the table: the six
 * `DataTable` states include `reloading`, which keeps the toolbar and the rows
 * in place, and that only works if the previous page is still there to show.
 */
export function useApplications(
  query: AdminApplicationQuery,
): UseQueryResult<AdminApplicationList, ApiError> {
  return useQuery<AdminApplicationList, ApiError>({
    queryKey: complianceKeys.list(query),
    /*
     * `getEnvelope`, not `get`: the pagination meta is a sibling of `data`, and
     * the unwrapping `get` does would return the rows and drop the page count.
     */
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(ADMIN_APPLICATION_ENDPOINTS.LIST, {
        params: {
          page: query.page,
          limit: query.limit,
          ...(query.status === undefined ? {} : { status: query.status }),
          ...(query.search === undefined || query.search === '' ? {} : { search: query.search }),
          ...(query.submittedFrom === undefined ? {} : { submittedFrom: query.submittedFrom }),
          ...(query.submittedTo === undefined ? {} : { submittedTo: query.submittedTo }),
          ...(query.overdueOnly === true ? { overdueOnly: 'true' } : {}),
        },
      });

      return { items: envelope.data, meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}
