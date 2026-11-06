import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { ADMIN_VENDOR_ENDPOINTS } from '@/features/admin-vendors/endpoints';
import { toAdminVendor } from '@/features/admin-vendors/normalize';
import type { ProfilePatch } from '@/features/admin-vendors/profile-rules';
import type { AdminVendor, VendorOperationalStatus } from '@/features/admin-vendors/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminVendorKeys } from './keys';

/*
 * No optimistic updates (plan/03 §7): each action can be refused with a 409 for
 * a rule the client cannot read in full, and painting the result first only to
 * take it back is worse than waiting a moment.
 */

function useInvalidateAdminVendors(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminVendorKeys.all });
  };
}

export interface UpdateOperationVariables {
  id: string;
  operationalStatus: VendorOperationalStatus;
  /** Sent only when it differs from what the vendor has now. */
  isActive?: boolean;
}

/** `PATCH …/operation`. The body is `.strict()`: exactly these two keys, no more. */
export function useUpdateVendorOperation(): UseMutationResult<
  AdminVendor,
  ApiError,
  UpdateOperationVariables
> {
  const invalidate = useInvalidateAdminVendors();
  return useMutation<AdminVendor, ApiError, UpdateOperationVariables>({
    mutationFn: async ({ id, operationalStatus, isActive }) =>
      toAdminVendor(
        await apiClient.patch(
          ADMIN_VENDOR_ENDPOINTS.OPERATION,
          { operationalStatus, ...(isActive === undefined ? {} : { isActive }) },
          { params: { id } },
        ),
      ),
    onSuccess: invalidate,
  });
}

export interface UpdateFeaturedVariables {
  id: string;
  isFeatured: boolean;
  featuredSortOrder: number;
}

/**
 * `PATCH …/featured`. **Both keys, always.** `featuredSortOrder` has a Zod
 * `.default(0)` and the repository writes it unconditionally, so omitting it
 * while switching a vendor off silently resets its position to 0 (plan/03 §5.6).
 */
export function useUpdateVendorFeatured(): UseMutationResult<
  AdminVendor,
  ApiError,
  UpdateFeaturedVariables
> {
  const invalidate = useInvalidateAdminVendors();
  return useMutation<AdminVendor, ApiError, UpdateFeaturedVariables>({
    mutationFn: async ({ id, isFeatured, featuredSortOrder }) =>
      toAdminVendor(
        await apiClient.patch(
          ADMIN_VENDOR_ENDPOINTS.FEATURED,
          { isFeatured, featuredSortOrder },
          { params: { id } },
        ),
      ),
    onSuccess: invalidate,
  });
}

export interface UpdateProfileVariables {
  id: string;
  patch: ProfilePatch;
}

/** `PATCH …/profile` with only the keys that changed. */
export function useUpdateVendorProfile(): UseMutationResult<
  AdminVendor,
  ApiError,
  UpdateProfileVariables
> {
  const invalidate = useInvalidateAdminVendors();
  return useMutation<AdminVendor, ApiError, UpdateProfileVariables>({
    mutationFn: async ({ id, patch }) =>
      toAdminVendor(
        await apiClient.patch(ADMIN_VENDOR_ENDPOINTS.PROFILE, patch, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}
