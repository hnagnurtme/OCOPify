import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { operations } from '@repo/api-contract';

import { apiClient, type ApiError } from '@/lib/http/client';

import { complianceKeys } from './keys';

type Data<T> = T extends { content: { 'application/json': { data: infer D } } } ? D : never;
type Envelope<T> = T extends { content: { 'application/json': infer E } } ? E : never;

type RenewalEnvelope = Envelope<
  operations['ComplianceRenewalsController_list_v1']['responses'][200]
>;

export type RenewalListItem = RenewalEnvelope['data'][number];
export type RenewalStatus = RenewalListItem['status'];
export type RenewalDetail = Data<
  operations['ComplianceRenewalsController_get_v1']['responses'][200]
>;
export type CertificationView = RenewalDetail['renewal'];

export const RENEWAL_STATUSES = [
  'PENDING',
  'NEED_INFO',
] as const satisfies readonly RenewalStatus[];

export interface RenewalQuery {
  page: number;
  limit: number;
  status?: RenewalStatus | undefined;
}

export interface RenewalPage {
  items: RenewalListItem[];
  meta: RenewalEnvelope['meta'];
}

/** Open renewals of product OCOP certificates (plan/10 4b, Q49). */
export function useRenewals(query: RenewalQuery): UseQueryResult<RenewalPage, ApiError> {
  return useQuery<RenewalPage, ApiError>({
    queryKey: complianceKeys.renewals(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope('/api/v1/compliance/renewals', {
        params: {
          page: query.page,
          limit: query.limit,
          ...(query.status === undefined ? {} : { status: query.status }),
        },
      });
      return { items: envelope.data, meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function useRenewal(id: string | undefined): UseQueryResult<RenewalDetail, ApiError> {
  return useQuery<RenewalDetail, ApiError>({
    queryKey: complianceKeys.renewal(id ?? ''),
    queryFn: () => {
      if (id === undefined) throw new Error('No renewal to load');
      return apiClient.get('/api/v1/compliance/renewals/{id}', { params: { id } });
    },
    enabled: id !== undefined,
    // A signed document link lives fifteen minutes; refetch well inside that.
    staleTime: 5 * 60 * 1000,
  });
}

/*
 * Every decision invalidates the renewals and the certificate list: approval
 * swaps the product's current certificate, which `/compliance/certifications`
 * and the overview count.
 */
function useInvalidateRenewals(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: complianceKeys.renewalsAll }),
      queryClient.invalidateQueries({ queryKey: ['compliance-ocop-certifications'] }),
      queryClient.invalidateQueries({ queryKey: complianceKeys.summary() }),
    ]);
  };
}

/**
 * "Phê duyệt gia hạn" goes through the existing verification endpoint
 * (`POST admin/product-certifications/:id/verification`, on `ComplianceDesk`
 * since plan/10 0d): it swaps the current certificate under the product lock.
 */
export function useApproveRenewal(
  id: string | undefined,
): UseMutationResult<unknown, ApiError, undefined> {
  const invalidate = useInvalidateRenewals();
  return useMutation<unknown, ApiError, undefined>({
    mutationFn: () => {
      if (id === undefined) throw new Error('No renewal to act on');
      return apiClient.post('/api/v1/admin/product-certifications/{id}/verification', undefined, {
        params: { id },
      });
    },
    onSuccess: invalidate,
  });
}

export function useRequestRenewalInfo(
  id: string | undefined,
): UseMutationResult<RenewalDetail, ApiError, string> {
  const invalidate = useInvalidateRenewals();
  return useMutation<RenewalDetail, ApiError, string>({
    mutationFn: (note) => {
      if (id === undefined) throw new Error('No renewal to act on');
      return apiClient.post(
        '/api/v1/compliance/renewals/{id}/info-request',
        { note },
        {
          params: { id },
        },
      );
    },
    onSuccess: invalidate,
  });
}

export function useRejectRenewal(
  id: string | undefined,
): UseMutationResult<RenewalDetail, ApiError, string> {
  const invalidate = useInvalidateRenewals();
  return useMutation<RenewalDetail, ApiError, string>({
    mutationFn: (note) => {
      if (id === undefined) throw new Error('No renewal to act on');
      return apiClient.post(
        '/api/v1/compliance/renewals/{id}/rejection',
        { note },
        {
          params: { id },
        },
      );
    },
    onSuccess: invalidate,
  });
}
