import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_CATALOG_ENDPOINTS } from '@/features/vendor-catalog/endpoints';
import type { VendorCertificationList } from '@/features/vendor-catalog/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorCatalogKeys } from './keys';

/** An hour: a certificate's expiry date does not move between two page views. */
const CERTIFICATION_STALE_TIME = 60 * 60 * 1000;

/**
 * The shop's OCOP certificates, soonest expiry first — which is the server's
 * default order, so the banner reads the first row and stops.
 *
 * `getEnvelope` for the same reason as the product list: the page count lives
 * beside `data`, not inside it.
 */
export function useVendorCertifications(): UseQueryResult<VendorCertificationList, ApiError> {
  return useQuery<VendorCertificationList, ApiError>({
    queryKey: vendorCatalogKeys.certifications(),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(VENDOR_CATALOG_ENDPOINTS.CERTIFICATIONS, {
        params: { page: 1, limit: 100, isCurrent: 'true' },
      });
      return { items: envelope.data, meta: envelope.meta };
    },
    staleTime: CERTIFICATION_STALE_TIME,
  });
}
