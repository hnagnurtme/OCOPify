import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_APPLICATION_ENDPOINTS } from '@/features/vendor-onboarding';
import type { AdminApplicationDetail } from '@/features/vendor-onboarding';
import { apiClient, type ApiError } from '@/lib/http/client';

import { complianceKeys } from './keys';

/**
 * One hồ sơ, as a reviewer sees it: the unmasked national ID, signed URLs for
 * the attachments, and the event log.
 *
 * That payload is identifying data. It is never written to a query key, never
 * logged, and never put in a URL — the id in the key is the application's, not
 * the applicant's.
 */
export function useApplicationDetail(
  id: string | undefined,
): UseQueryResult<AdminApplicationDetail, ApiError> {
  return useQuery<AdminApplicationDetail, ApiError>({
    queryKey: complianceKeys.detail(id ?? ''),
    queryFn: () => apiClient.get(ADMIN_APPLICATION_ENDPOINTS.DETAIL, { params: { id: id ?? '' } }),
    enabled: id !== undefined,
  });
}
