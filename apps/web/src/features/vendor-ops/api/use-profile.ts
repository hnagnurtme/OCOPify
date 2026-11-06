import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { VENDOR_OPS_ENDPOINTS } from '@/features/vendor-ops/endpoints';
import { toLegalProfile, toProfile } from '@/features/vendor-ops/normalize';
import type { VendorLegalProfile, VendorSelfProfile } from '@/features/vendor-ops/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorOpsKeys } from './keys';

/**
 * The editable half of the shop record.
 *
 * Only the keys the server accepts appear here. The refused ones — `slug`,
 * `name`, `taxId`, the operational switches, the derived counters — are not
 * listed, and sending one answers 400 because the Zod schema is `.strict()`
 * (plan/06 §4.3).
 */
export interface UpdateProfileBody {
  displayName?: string;
  hotline?: string | null;
  description?: string | null;
  addressProvince?: string | null;
  addressDistrict?: string | null;
  addressWard?: string | null;
  addressDetail?: string | null;
  logoAssetId?: string | null;
  coverAssetId?: string | null;
}

export function useVendorProfile(): UseQueryResult<VendorSelfProfile, ApiError> {
  return useQuery<VendorSelfProfile, ApiError>({
    queryKey: vendorOpsKeys.profile,
    queryFn: async () => toProfile(await apiClient.get(VENDOR_OPS_ENDPOINTS.PROFILE)),
  });
}

export function useUpdateVendorProfile(): UseMutationResult<
  VendorSelfProfile,
  ApiError,
  UpdateProfileBody
> {
  const queryClient = useQueryClient();

  return useMutation<VendorSelfProfile, ApiError, UpdateProfileBody>({
    mutationFn: async (body) =>
      toProfile(await apiClient.patch(VENDOR_OPS_ENDPOINTS.PROFILE, body)),
    onSuccess: async (profile) => {
      queryClient.setQueryData(vendorOpsKeys.profile, profile);
      await queryClient.invalidateQueries({ queryKey: vendorOpsKeys.profile });
    },
  });
}

/** The accepted application's legal half. Read-only; fetched only once the tab opens. */
export function useVendorLegalProfile(options: {
  isEnabled: boolean;
}): UseQueryResult<VendorLegalProfile, ApiError> {
  return useQuery<VendorLegalProfile, ApiError>({
    queryKey: vendorOpsKeys.legalProfile,
    queryFn: async () => toLegalProfile(await apiClient.get(VENDOR_OPS_ENDPOINTS.PROFILE_LEGAL)),
    enabled: options.isEnabled,
    // Signed URLs live 15 minutes; refetching on focus would only churn them.
    staleTime: 5 * 60 * 1000,
  });
}
