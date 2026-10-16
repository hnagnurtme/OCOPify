import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_ENDPOINTS } from '@/features/vendors/endpoints';
import type { VendorCollectionDetailItem } from '@/features/vendors/types';
import { apiClient, type ApiError } from '@/lib/http/client';

export function useVendorCollectionDetail(
  slug: string | undefined,
  collectionSlug: string | undefined,
  page = 1,
  limit = 8,
): UseQueryResult<VendorCollectionDetailItem, ApiError> {
  return useQuery<VendorCollectionDetailItem, ApiError>({
    queryKey: ['vendors', 'collection-detail', slug, collectionSlug, page, limit],
    queryFn: async () => {
      if (!slug || !collectionSlug) throw new Error('Vendor slug and collection slug are required');
      const raw: unknown = await apiClient.get(VENDOR_ENDPOINTS.VENDOR_COLLECTION_DETAIL, {
        params: { slug, collectionSlug, page, limit },
      });

      // Handle nested envelope { data: collectionDetail }
      if (raw && typeof raw === 'object' && 'data' in raw && !('products' in raw) && raw.data) {
        return (raw as { data: VendorCollectionDetailItem }).data;
      }

      return raw as VendorCollectionDetailItem;
    },
    enabled: Boolean(slug && collectionSlug),
    staleTime: 5 * 60 * 1000,
  });
}
