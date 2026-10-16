import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { ADMIN_APPLICATION_ENDPOINTS } from '@/features/vendor-onboarding';
import type { AcceptApplicationResult, VendorApplication } from '@/features/vendor-onboarding';
import { apiClient, type ApiError } from '@/lib/http/client';

import { complianceKeys } from './keys';

/**
 * The three decisions a reviewer can take.
 *
 * Written out one by one rather than through a shared helper: the request body
 * type is derived from the literal path, and a helper taking a union of paths
 * cannot resolve it — which is how an `as never` gets into a mutation and
 * unties the client from the contract.
 *
 * Each invalidates the whole `admin-vendor-applications` key. Narrower is wrong
 * here: the queue is filtered by status, so a decision moves the row between
 * filters, and the open hồ sơ is showing a verdict that is now stale.
 *
 * Correctness does not rest on a disabled button. `SUBMITTED → SUBMITTED` is
 * not a legal transition, so the second of a double click is refused by the
 * state machine; the pending state is a courtesy.
 */

function useInvalidateQueue(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: complianceKeys.all });
  };
}

export interface RequestInfoBody {
  message: string;
  requestedChanges?: { fields?: string[]; documents?: string[] };
}

export function useRequestInfo(
  id: string | undefined,
): UseMutationResult<VendorApplication, ApiError, RequestInfoBody> {
  const invalidate = useInvalidateQueue();

  return useMutation<VendorApplication, ApiError, RequestInfoBody>({
    mutationFn: (body) => {
      if (id === undefined) throw new Error('No application to act on');
      return apiClient.post(ADMIN_APPLICATION_ENDPOINTS.REQUEST_INFO, body, { params: { id } });
    },
    onSuccess: invalidate,
  });
}

export function useRejectApplication(
  id: string | undefined,
): UseMutationResult<VendorApplication, ApiError, { reason: string }> {
  const invalidate = useInvalidateQueue();

  return useMutation<VendorApplication, ApiError, { reason: string }>({
    mutationFn: (body) => {
      if (id === undefined) throw new Error('No application to act on');
      return apiClient.post(ADMIN_APPLICATION_ENDPOINTS.REJECT, body, { params: { id } });
    },
    onSuccess: invalidate,
  });
}

/**
 * Approval answers with the hồ sơ **and** the gian hàng it created, because the
 * two happen in one transaction — the caller needs the new vendor's slug to
 * link to the storefront it just opened.
 */
export function useAcceptApplication(
  id: string | undefined,
): UseMutationResult<AcceptApplicationResult, ApiError, undefined> {
  const invalidate = useInvalidateQueue();

  return useMutation<AcceptApplicationResult, ApiError, undefined>({
    mutationFn: () => {
      if (id === undefined) throw new Error('No application to act on');
      return apiClient.post(ADMIN_APPLICATION_ENDPOINTS.ACCEPT, undefined, { params: { id } });
    },
    onSuccess: invalidate,
  });
}
