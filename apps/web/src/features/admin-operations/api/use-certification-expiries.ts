import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_OPERATIONS_ENDPOINTS } from '@/features/admin-operations/endpoints';
import { toCertificationExpiryRow } from '@/features/admin-operations/normalize';
import type {
  CertificationExpiryPage,
  CertificationExpiryQuery,
  CertificationExpiryStats,
} from '@/features/admin-operations/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminOperationsKeys } from './keys';

/**
 * One page of certificates, expired first then soonest-to-lapse (the API's
 * order). Shared with the CSV export, which walks every page with the same
 * filters so the file and the table never disagree.
 */
export async function fetchCertificationExpiryPage(
  query: CertificationExpiryQuery,
): Promise<CertificationExpiryPage> {
  const envelope = await apiClient.getEnvelope(ADMIN_OPERATIONS_ENDPOINTS.CERTIFICATION_EXPIRIES, {
    params: {
      page: query.page,
      limit: query.limit,
      withinDays: query.withinDays,
      ...(query.kind === undefined ? {} : { kind: query.kind }),
      ...(query.state === undefined ? {} : { state: query.state }),
      ...(query.q === undefined || query.q === '' ? {} : { q: query.q }),
    },
  });
  return { items: envelope.data.map(toCertificationExpiryRow), meta: envelope.meta };
}

export function useCertificationExpiries(
  query: CertificationExpiryQuery,
): UseQueryResult<CertificationExpiryPage, ApiError> {
  return useQuery<CertificationExpiryPage, ApiError>({
    queryKey: adminOperationsKeys.certifications.list(query),
    queryFn: () => fetchCertificationExpiryPage(query),
    placeholderData: keepPreviousData,
  });
}

/** The KPI strip: expired, the 30/60/90 bands, products hidden right now. */
export function useCertificationExpiryStats(): UseQueryResult<CertificationExpiryStats, ApiError> {
  return useQuery<CertificationExpiryStats, ApiError>({
    queryKey: adminOperationsKeys.certifications.stats(),
    queryFn: () => apiClient.get(ADMIN_OPERATIONS_ENDPOINTS.CERTIFICATION_EXPIRIES_STATS),
  });
}
