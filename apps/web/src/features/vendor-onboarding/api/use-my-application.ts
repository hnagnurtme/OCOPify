import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_APPLICATION_ENDPOINTS } from '@/features/vendor-onboarding/endpoints';
import type { VendorApplication } from '@/features/vendor-onboarding/types';
import { ApiError, apiClient } from '@/lib/http/client';

import { vendorApplicationKeys } from './keys';

const NOT_FOUND = 404;

/**
 * The caller's own application, or `null` when they have never started one.
 *
 * A 404 is an answer here, not a failure: "no application yet" is the state of
 * every customer who opens the wizard, and retrying it would hammer the
 * endpoint for all of them.
 */
export function useMyApplication(): UseQueryResult<VendorApplication | null, ApiError> {
  return useQuery<VendorApplication | null, ApiError>({
    queryKey: vendorApplicationKeys.mine(),
    queryFn: async () => {
      try {
        return await apiClient.get(VENDOR_APPLICATION_ENDPOINTS.ME);
      } catch (error) {
        if (error instanceof ApiError && error.status === NOT_FOUND) return null;
        throw error;
      }
    },
    retry: (failureCount, error) => error.status !== NOT_FOUND && failureCount < 2,
  });
}
