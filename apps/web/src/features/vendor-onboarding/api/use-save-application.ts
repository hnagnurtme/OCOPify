import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { VENDOR_APPLICATION_ENDPOINTS } from '@/features/vendor-onboarding/endpoints';
import type {
  ApplicationCreateInput,
  ApplicationDraftInput,
  VendorApplication,
} from '@/features/vendor-onboarding/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorApplicationKeys } from './keys';

/**
 * The two writes are genuinely different shapes, so they are two variants
 * rather than one partial.
 *
 * `POST` is `getOrCreateDraft` and needs every mandatory legal field — there is
 * no row to patch yet, and the table's NOT NULL columns say so. That is why the
 * draft comes into existence when step 2 is completed, not when the wizard
 * opens: a half-filled step 2 has nothing to store.
 */
export type SaveApplicationVariables =
  | { kind: 'create'; input: ApplicationCreateInput }
  | { kind: 'update'; id: string; input: ApplicationDraftInput };

/**
 * One call per completed step, not one at the end: an applicant filling four
 * steps on a phone in a cooperative's office loses the lot if the only write
 * happens on submit. Steps 2 and 3 are already on the server by the time they
 * reach step 4.
 */
export function useSaveApplication(): UseMutationResult<
  VendorApplication,
  ApiError,
  SaveApplicationVariables
> {
  const queryClient = useQueryClient();

  return useMutation<VendorApplication, ApiError, SaveApplicationVariables>({
    mutationFn: async (variables) => {
      if (variables.kind === 'create') {
        /*
         * Idempotent per user on the server, so a double submit from a flaky
         * connection cannot leave two drafts behind.
         */
        return apiClient.post(VENDOR_APPLICATION_ENDPOINTS.CREATE, variables.input);
      }

      return apiClient.put(VENDOR_APPLICATION_ENDPOINTS.UPDATE, variables.input, {
        params: { id: variables.id },
      });
    },
    onSuccess: (application) => {
      /*
       * The server's copy wins rather than being merged into the local draft:
       * it has normalised the tax id and stamped `updatedAt`, and keeping the
       * local values hides both until the next reload.
       */
      queryClient.setQueryData(vendorApplicationKeys.mine(), application);
    },
  });
}
