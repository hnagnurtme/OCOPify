import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { VENDOR_OPS_ENDPOINTS } from '@/features/vendor-ops/endpoints';
import type {
  OcopCertification,
  OcopCertificationList,
  OcopRenewalBody,
} from '@/features/vendor-ops/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorOpsKeys } from './keys';

/** The API's page ceiling: a shop holds a handful of star certificates. */
const PAGE_SIZE = 100;

/**
 * Every OCOP star certificate of the shop, soonest expiry first, plus the four
 * counters. The counters are the server's, over the whole shop; the rows are
 * only what the table and the side cards draw (DR-0054).
 */
export function useOcopCertifications(): UseQueryResult<OcopCertificationList, ApiError> {
  return useQuery<OcopCertificationList, ApiError>({
    queryKey: vendorOpsKeys.ocopCertifications,
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(VENDOR_OPS_ENDPOINTS.OCOP_CERTIFICATIONS, {
        params: { page: 1, limit: PAGE_SIZE, sortBy: 'expiresAt', sortOrder: 'asc' },
      });
      return { items: envelope.data, stats: envelope.meta.stats };
    },
  });
}

/** `NEED_INFO → PENDING`: the shop's corrected papers for a renewal the platform sent back. */
export function useResubmitOcopRenewal(): UseMutationResult<
  OcopCertification,
  ApiError,
  { id: string; body: OcopRenewalBody }
> {
  const queryClient = useQueryClient();

  return useMutation<OcopCertification, ApiError, { id: string; body: OcopRenewalBody }>({
    mutationFn: ({ id, body }) =>
      apiClient.post(VENDOR_OPS_ENDPOINTS.OCOP_CERTIFICATION_RESUBMISSION, body, {
        params: { id },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: vendorOpsKeys.ocopCertifications });
    },
  });
}

export function useRenewOcopCertification(): UseMutationResult<
  OcopCertification,
  ApiError,
  { id: string; body: OcopRenewalBody }
> {
  const queryClient = useQueryClient();

  return useMutation<OcopCertification, ApiError, { id: string; body: OcopRenewalBody }>({
    mutationFn: ({ id, body }) =>
      apiClient.post(VENDOR_OPS_ENDPOINTS.OCOP_CERTIFICATION_RENEWAL, body, { params: { id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: vendorOpsKeys.ocopCertifications });
    },
  });
}
