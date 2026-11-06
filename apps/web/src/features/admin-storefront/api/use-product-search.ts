import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_STOREFRONT_ENDPOINTS } from '@/features/admin-storefront/endpoints';
import type { PickedProduct } from '@/features/admin-storefront/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminStorefrontKeys } from './keys';

/** A picker shows a short list and asks for a sharper term rather than paging. */
const SEARCH_LIMIT = 10;

/**
 * Published products whose name matches, for the carousel picker. Only
 * `PUBLISHED` is asked for: the server refuses a product that is not on the
 * storefront, so offering a draft would only produce a 422. Disabled until
 * there is a term, like the cooperative picker.
 */
export function useProductSearch(search: string): UseQueryResult<PickedProduct[], ApiError> {
  const term = search.trim();
  return useQuery<PickedProduct[], ApiError>({
    queryKey: adminStorefrontKeys.productSearch(term),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(ADMIN_STOREFRONT_ENDPOINTS.PRODUCTS, {
        params: { search: term, status: 'PUBLISHED', page: 1, limit: SEARCH_LIMIT },
      });
      return envelope.data.map((row) => ({
        id: row.id,
        name: row.name,
        vendorName: typeof row.vendorName === 'string' ? row.vendorName : null,
        isPublic: true,
      }));
    },
    enabled: term !== '',
  });
}
