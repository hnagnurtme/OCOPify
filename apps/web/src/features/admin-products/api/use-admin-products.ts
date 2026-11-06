import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_PRODUCT_ENDPOINTS } from '@/features/admin-products/endpoints';
import {
  toAdminProductDetail,
  toAdminProductImageReview,
  toAdminProductSummary,
} from '@/features/admin-products/normalize';
import type {
  AdminProductDetail,
  AdminProductImageReviewList,
  AdminProductList,
  AdminProductQuery,
} from '@/features/admin-products/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminProductKeys } from './keys';

/**
 * Every shop's catalogue in one list, which is what makes this the moderation
 * queue rather than a second vendor screen (DR-0016).
 *
 * `getEnvelope`, not `get`: `meta` is a sibling of `data` and carries the page
 * count, so unwrapping would hand back the rows and drop the pager.
 *
 * `keepPreviousData` is what makes the `reloading` state of `DataTable`
 * possible: changing a tab keeps the previous rows under a staleness marker
 * instead of blanking the page mid-review.
 */
export function useAdminProducts(
  query: AdminProductQuery,
  isEnabled = true,
): UseQueryResult<AdminProductList, ApiError> {
  return useQuery<AdminProductList, ApiError>({
    queryKey: adminProductKeys.list(query),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(ADMIN_PRODUCT_ENDPOINTS.PRODUCTS, {
        params: {
          page: query.page,
          limit: query.limit,
          sortBy: query.sortBy,
          sortOrder: query.sortOrder,
          ...(query.search === undefined || query.search === '' ? {} : { search: query.search }),
          ...(query.status === undefined ? {} : { status: query.status }),
        },
      });

      // The contract's nullable columns arrive as `unknown`; `normalize.ts`
      // checks them at runtime, which is the one place the two shapes meet.
      return { items: envelope.data.map(toAdminProductSummary), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
    enabled: isEnabled,
  });
}

/** One product with its variants, images and certificates, all read-only here. */
export function useAdminProductDetail(
  id: string | undefined,
): UseQueryResult<AdminProductDetail, ApiError> {
  return useQuery<AdminProductDetail, ApiError>({
    queryKey: adminProductKeys.detail(id ?? ''),
    queryFn: async () => {
      if (id === undefined) throw new Error('No product to read');
      return toAdminProductDetail(
        await apiClient.get(ADMIN_PRODUCT_ENDPOINTS.PRODUCT, { params: { id } }),
      );
    },
    enabled: id !== undefined,
  });
}

/**
 * The image queue: PENDING only, newest first (the server default). Approved
 * and refused images leave it, so there is no status filter to offer.
 */
export function useAdminProductImages(
  page: number,
  limit: number,
): UseQueryResult<AdminProductImageReviewList, ApiError> {
  return useQuery<AdminProductImageReviewList, ApiError>({
    queryKey: adminProductKeys.images(page),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(ADMIN_PRODUCT_ENDPOINTS.IMAGES, {
        params: { page, limit, status: 'PENDING' },
      });
      return { items: envelope.data.map(toAdminProductImageReview), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}
