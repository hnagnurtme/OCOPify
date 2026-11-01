import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ADMIN_STOREFRONT_ENDPOINTS } from '@/features/admin-storefront/endpoints';
import { toStorefrontVendor } from '@/features/admin-storefront/normalize';
import type { StorefrontVendor } from '@/features/admin-storefront/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminStorefrontKeys } from './keys';

/** The API's page ceiling; the home page shows a handful, so one page is all of them. */
const FEATURED_LIMIT = 100;
/** A picker shows a short list and asks for a sharper term rather than paging. */
const SEARCH_LIMIT = 10;

/**
 * Every featured cooperative, in the order the storefront reads them
 * (`featuredSortOrder` ascending). The admin list endpoint orders by creation
 * date, so the order is restored here.
 */
export function useFeaturedVendors(): UseQueryResult<StorefrontVendor[], ApiError> {
  return useQuery<StorefrontVendor[], ApiError>({
    queryKey: adminStorefrontKeys.featuredVendors(),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(ADMIN_STOREFRONT_ENDPOINTS.VENDORS, {
        params: { isFeatured: 'true', page: 1, limit: FEATURED_LIMIT },
      });
      return envelope.data
        .map(toStorefrontVendor)
        .sort((left, right) => left.featuredSortOrder - right.featuredSortOrder);
    },
  });
}

/**
 * Cooperatives not yet featured whose name matches. Disabled until there is a
 * term: an empty picker reads better than the first ten rows of the table.
 */
export function useVendorSearch(search: string): UseQueryResult<StorefrontVendor[], ApiError> {
  const term = search.trim();
  return useQuery<StorefrontVendor[], ApiError>({
    queryKey: adminStorefrontKeys.vendorSearch(term),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(ADMIN_STOREFRONT_ENDPOINTS.VENDORS, {
        params: { isFeatured: 'false', search: term, page: 1, limit: SEARCH_LIMIT },
      });
      return envelope.data.map(toStorefrontVendor);
    },
    enabled: term !== '',
  });
}

export interface SetVendorFeaturedVariables {
  id: string;
  isFeatured: boolean;
  featuredSortOrder: number;
}

/** Feature and un-feature are the same `PATCH admin/vendors/:id/featured`. */
export function useSetVendorFeatured(): UseMutationResult<
  StorefrontVendor,
  ApiError,
  SetVendorFeaturedVariables
> {
  const queryClient = useQueryClient();
  return useMutation<StorefrontVendor, ApiError, SetVendorFeaturedVariables>({
    mutationFn: async ({ id, isFeatured, featuredSortOrder }) =>
      toStorefrontVendor(
        await apiClient.patch(
          ADMIN_STOREFRONT_ENDPOINTS.VENDOR_FEATURED,
          { isFeatured, featuredSortOrder },
          { params: { id } },
        ),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminStorefrontKeys.vendors });
    },
  });
}
