import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { ADMIN_OPERATIONS_ENDPOINTS } from '@/features/admin-operations/endpoints';
import { toSuspensionLiftResult } from '@/features/admin-operations/normalize';
import type {
  LiftVendorSuspensionBody,
  SuspendVendorBody,
  SuspensionLiftResult,
  VendorSuspensionRecord,
} from '@/features/admin-operations/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminOperationsKeys } from './keys';

/**
 * Both writes invalidate the whole `vendorOperations` root: the row's chip and
 * its button change, and the strip of counts above the table reads the same
 * population (keys.ts).
 */
function useInvalidateVendorOperations(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminOperationsKeys.vendorOperations.all });
  };
}

export interface SuspendVendorVariables {
  vendorId: string;
  body: SuspendVendorBody;
}

/** `POST admin/vendors/:id/suspension` — the shop goes OFFLINE for at least 7 days. */
export function useSuspendVendor(): UseMutationResult<
  VendorSuspensionRecord,
  ApiError,
  SuspendVendorVariables
> {
  const invalidate = useInvalidateVendorOperations();

  return useMutation<VendorSuspensionRecord, ApiError, SuspendVendorVariables>({
    mutationFn: ({ vendorId, body }) =>
      apiClient.post(ADMIN_OPERATIONS_ENDPOINTS.VENDOR_SUSPENSION, body, {
        params: { id: vendorId },
      }),
    onSuccess: invalidate,
  });
}

export interface LiftVendorSuspensionVariables {
  vendorId: string;
  body: LiftVendorSuspensionBody;
}

/**
 * `DELETE admin/vendors/:id/suspension`. The body rides on `RequestInit.body`:
 * `apiClient.delete` takes no body argument, and the type above still pins it
 * to the contract's `LiftVendorSuspensionDto`.
 */
export function useLiftVendorSuspension(): UseMutationResult<
  SuspensionLiftResult,
  ApiError,
  LiftVendorSuspensionVariables
> {
  const invalidate = useInvalidateVendorOperations();

  return useMutation<SuspensionLiftResult, ApiError, LiftVendorSuspensionVariables>({
    mutationFn: async ({ vendorId, body }) =>
      toSuspensionLiftResult(
        await apiClient.delete(ADMIN_OPERATIONS_ENDPOINTS.VENDOR_SUSPENSION, {
          params: { id: vendorId },
          body: JSON.stringify(body),
        }),
      ),
    onSuccess: invalidate,
  });
}
