import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { VENDOR_APPLICATION_ENDPOINTS } from '@/features/vendor-onboarding/endpoints';
import type { VendorApplication } from '@/features/vendor-onboarding/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorApplicationKeys } from './keys';

/**
 * Submits for review.
 *
 * Double submit is handled by the state machine rather than by a client guard:
 * `SUBMITTED → SUBMITTED` is not a legal transition, so the second call is
 * refused by the server. The UI still disables the button while the first is in
 * flight — but it relies on the server for correctness, not on the button.
 */
export function useSubmitApplication(
  applicationId: string | undefined,
): UseMutationResult<VendorApplication, ApiError, void> {
  const queryClient = useQueryClient();

  return useMutation<VendorApplication, ApiError>({
    mutationFn: () => {
      if (applicationId === undefined) throw new Error('No application to submit');
      return apiClient.post(VENDOR_APPLICATION_ENDPOINTS.SUBMIT, undefined, {
        params: { id: applicationId },
      });
    },
    onSuccess: (application) => {
      queryClient.setQueryData(vendorApplicationKeys.mine(), application);
    },
  });
}
