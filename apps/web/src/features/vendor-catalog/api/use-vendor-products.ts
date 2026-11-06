import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { VENDOR_CATALOG_ENDPOINTS } from '@/features/vendor-catalog/endpoints';
import { toVendorProductDetail, toVendorProductSummary } from '@/features/vendor-catalog/normalize';
import type {
  VendorProductDetail,
  VendorProductList,
  VendorProductQuery,
} from '@/features/vendor-catalog/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorCatalogKeys } from './keys';

/**
 * The shop's own catalogue, drafts and pending rows included.
 *
 * `getEnvelope`, not `get`: `meta` is a sibling of `data`, and it carries both
 * the page count and the three counters at the top of the screen. Unwrapping
 * would hand back the rows and drop both (`plan/02-vendor-catalog.md` §7).
 *
 * `keepPreviousData` is what makes the `reloading` state of `DataTable`
 * possible: changing a tab keeps the previous rows under a staleness marker
 * instead of blanking the page.
 */
export function useVendorProducts(
  query: VendorProductQuery,
): UseQueryResult<VendorProductList, ApiError> {
  return useQuery<VendorProductList, ApiError>({
    queryKey: vendorCatalogKeys.list(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(VENDOR_CATALOG_ENDPOINTS.PRODUCTS, {
        params: {
          page: query.page,
          limit: query.limit,
          sortBy: query.sortBy,
          sortOrder: query.sortOrder,
          ...(query.search === undefined || query.search === '' ? {} : { search: query.search }),
          ...(query.status === undefined ? {} : { status: query.status }),
          ...(query.categoryId === undefined ? {} : { categoryId: query.categoryId }),
          ...(query.certificationState === undefined
            ? {}
            : { certificationState: query.certificationState }),
          ...(query.stockState === undefined ? {} : { stockState: query.stockState }),
        },
      });

      // The contract's nullable columns arrive as `unknown`; `normalize.ts`
      // checks them at runtime, which is the one place the two shapes meet.
      return { items: envelope.data.map(toVendorProductSummary), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

/** One product with its variants, images and certificates. */
export function useVendorProductDetail(
  id: string | undefined,
  scope: 'vendor' | 'admin' = 'vendor',
): UseQueryResult<VendorProductDetail, ApiError> {
  return useQuery<VendorProductDetail, ApiError>({
    queryKey:
      scope === 'admin'
        ? ['admin-products', 'form-detail', id ?? '']
        : vendorCatalogKeys.detail(id ?? ''),
    queryFn: async () => {
      if (id === undefined) throw new Error('No product to read');
      // The admin endpoint returns the same document as the vendor one, so
      // the admin detail screen reuses the vendor form read-only (DR-0050).
      return toVendorProductDetail(
        scope === 'admin'
          ? await apiClient.get(VENDOR_CATALOG_ENDPOINTS.ADMIN_PRODUCT, { params: { id } })
          : await apiClient.get(VENDOR_CATALOG_ENDPOINTS.PRODUCT, { params: { id } }),
      );
    },
    enabled: id !== undefined,
  });
}
