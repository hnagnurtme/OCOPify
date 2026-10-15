import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ProductCardItem } from '@/features/home';
import { PRODUCT_ENDPOINTS } from '@/features/products/endpoints';
import { apiClient, type ApiError } from '@/lib/http/client';

export interface VendorProductsResult {
  items: ProductCardItem[];
  total: number;
}

export function useVendorProducts(
  vendorSlug: string | undefined,
  limit = 12,
): UseQueryResult<VendorProductsResult, ApiError> {
  return useQuery<VendorProductsResult, ApiError>({
    queryKey: ['vendors', 'products', vendorSlug, limit],
    queryFn: async () => {
      if (!vendorSlug) throw new Error('Vendor slug is required');
      const envelope = await apiClient.getEnvelope(PRODUCT_ENDPOINTS.VENDOR_PRODUCTS, {
        params: {
          slug: vendorSlug,
          limit,
        },
      });
      return {
        items: envelope.data,
        total: envelope.meta.total,
      };
    },
    enabled: Boolean(vendorSlug),
    staleTime: 5 * 60 * 1000,
  });
}
