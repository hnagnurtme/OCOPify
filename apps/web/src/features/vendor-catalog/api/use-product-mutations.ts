import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { VENDOR_CATALOG_ENDPOINTS } from '@/features/vendor-catalog/endpoints';
import { toVendorProductDetail } from '@/features/vendor-catalog/normalize';
import type {
  CreateProductBody,
  CreateVariantBody,
  UpdateProductBody,
  UpdateVariantBody,
  VendorProductDetail,
} from '@/features/vendor-catalog/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorCatalogKeys } from './keys';

/**
 * Every write on this screen invalidates the whole `vendor-products` key, not
 * just the row it touched. The reason is the tabs: changing a status moves the
 * row between `Đang bán`, `Chờ duyệt` and `Tạm ẩn`, and the three counters at
 * the top are computed over the whole shop. A narrower invalidation leaves a
 * product visible in a tab it no longer belongs to.
 *
 * The mutations are written out one by one rather than through a shared helper
 * taking a path: the request body type is derived from the literal path, and a
 * helper over a union of paths cannot resolve it — which is exactly how an
 * `as never` gets into a mutation and unties the client from the contract.
 */
function useInvalidateCatalog(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: vendorCatalogKeys.all });
  };
}

export function useCreateProduct(): UseMutationResult<
  VendorProductDetail,
  ApiError,
  CreateProductBody
> {
  const invalidate = useInvalidateCatalog();

  return useMutation<VendorProductDetail, ApiError, CreateProductBody>({
    mutationFn: async (body) =>
      toVendorProductDetail(await apiClient.post(VENDOR_CATALOG_ENDPOINTS.PRODUCTS, body)),
    onSuccess: invalidate,
  });
}

export function useUpdateProduct(
  id: string | undefined,
): UseMutationResult<VendorProductDetail, ApiError, UpdateProductBody> {
  const invalidate = useInvalidateCatalog();

  return useMutation<VendorProductDetail, ApiError, UpdateProductBody>({
    mutationFn: async (body) => {
      if (id === undefined) throw new Error('No product to update');
      return toVendorProductDetail(
        await apiClient.patch(VENDOR_CATALOG_ENDPOINTS.PRODUCT, body, { params: { id } }),
      );
    },
    onSuccess: invalidate,
  });
}

export interface CreateVariantVariables {
  productId: string;
  body: CreateVariantBody;
}

/**
 * The product id travels in the variables rather than in the hook arguments,
 * because the first variant of a brand-new product is created in the same
 * submit that created the product — and at the moment the hook is called, that
 * id does not exist yet.
 */
export function useCreateVariant(): UseMutationResult<
  VendorProductDetail,
  ApiError,
  CreateVariantVariables
> {
  const invalidate = useInvalidateCatalog();

  return useMutation<VendorProductDetail, ApiError, CreateVariantVariables>({
    mutationFn: async ({ productId, body }) =>
      toVendorProductDetail(
        await apiClient.post(VENDOR_CATALOG_ENDPOINTS.PRODUCT_VARIANTS, body, {
          params: { id: productId },
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useUpdateVariant(
  variantId: string | undefined,
): UseMutationResult<VendorProductDetail, ApiError, UpdateVariantBody> {
  const invalidate = useInvalidateCatalog();

  return useMutation<VendorProductDetail, ApiError, UpdateVariantBody>({
    mutationFn: async (body) => {
      if (variantId === undefined) throw new Error('No variant to update');
      return toVendorProductDetail(
        await apiClient.patch(VENDOR_CATALOG_ENDPOINTS.VARIANT, body, {
          params: { id: variantId },
        }),
      );
    },
    onSuccess: invalidate,
  });
}

/**
 * `Gửi duyệt`: `DRAFT → PENDING_REVIEW`, and nothing further. Publishing is the
 * platform's act (DR-0012 Q7), so there is no vendor-side path to `PUBLISHED`
 * anywhere in this module.
 *
 * Correctness does not rest on a disabled button: a product that is not `DRAFT`
 * is refused by the service and by the database trigger, so the second of a
 * double click fails on its own. The disabled state is a courtesy.
 */
export function useSubmitForReview(
  id: string | undefined,
): UseMutationResult<VendorProductDetail, ApiError, void> {
  const invalidate = useInvalidateCatalog();

  return useMutation<VendorProductDetail, ApiError>({
    mutationFn: async () => {
      if (id === undefined) throw new Error('No product to submit');
      return toVendorProductDetail(
        await apiClient.post(VENDOR_CATALOG_ENDPOINTS.SUBMISSION, undefined, { params: { id } }),
      );
    },
    onSuccess: invalidate,
  });
}

/** `Tạm ẩn`: `PUBLISHED → DRAFT`. Variants and stock are left untouched. */
export function useWithdrawFromSale(
  id: string | undefined,
): UseMutationResult<VendorProductDetail, ApiError, void> {
  const invalidate = useInvalidateCatalog();

  return useMutation<VendorProductDetail, ApiError>({
    mutationFn: async () => {
      if (id === undefined) throw new Error('No product to withdraw');
      return toVendorProductDetail(
        await apiClient.delete(VENDOR_CATALOG_ENDPOINTS.PUBLICATION, { params: { id } }),
      );
    },
    onSuccess: invalidate,
  });
}
