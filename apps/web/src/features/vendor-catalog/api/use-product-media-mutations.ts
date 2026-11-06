import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { VENDOR_CATALOG_ENDPOINTS } from '@/features/vendor-catalog/endpoints';
import { toVendorProductDetail } from '@/features/vendor-catalog/normalize';
import type {
  AttachProductImageBody,
  DeclareCertificationBody,
  VendorProductDetail,
} from '@/features/vendor-catalog/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorCatalogKeys } from './keys';

/**
 * The photo and certificate writes of DR-0055. Each returns the product's
 * detail (or, for the certificate, nothing the screen reads) and invalidates
 * the whole catalog key: a photo awaiting review changes the detail, and the
 * list shows the album's first picture.
 *
 * The product id travels in the variables, not in the hook arguments, for the
 * reason `useCreateVariant` documents: on the create page the id exists only
 * after `POST vendor/products` has answered.
 */
function useInvalidateCatalog(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: vendorCatalogKeys.all });
    await queryClient.invalidateQueries({ queryKey: vendorCatalogKeys.certifications() });
  };
}

export interface AttachImageVariables {
  productId: string;
  body: AttachProductImageBody;
}

/** Appends an uploaded photo to the album; it waits for the platform's review. */
export function useAttachProductImage(): UseMutationResult<
  VendorProductDetail,
  ApiError,
  AttachImageVariables
> {
  const invalidate = useInvalidateCatalog();

  return useMutation<VendorProductDetail, ApiError, AttachImageVariables>({
    mutationFn: async ({ productId, body }) =>
      toVendorProductDetail(
        await apiClient.post(VENDOR_CATALOG_ENDPOINTS.PRODUCT_IMAGES, body, {
          params: { id: productId },
        }),
      ),
    onSuccess: invalidate,
  });
}

/** Takes a photo off the album, a refused one included. */
export function useRemoveProductImage(): UseMutationResult<VendorProductDetail, ApiError, string> {
  const invalidate = useInvalidateCatalog();

  return useMutation<VendorProductDetail, ApiError, string>({
    mutationFn: async (imageId) =>
      toVendorProductDetail(
        await apiClient.delete(VENDOR_CATALOG_ENDPOINTS.PRODUCT_IMAGE, {
          params: { id: imageId },
        }),
      ),
    onSuccess: invalidate,
  });
}

export interface ReorderImagesVariables {
  productId: string;
  /** Every image id the album holds, in the new order; the first is the cover. */
  imageIds: string[];
}

export function useReorderProductImages(): UseMutationResult<
  VendorProductDetail,
  ApiError,
  ReorderImagesVariables
> {
  const invalidate = useInvalidateCatalog();

  return useMutation<VendorProductDetail, ApiError, ReorderImagesVariables>({
    mutationFn: async ({ productId, imageIds }) =>
      toVendorProductDetail(
        await apiClient.put(
          VENDOR_CATALOG_ENDPOINTS.PRODUCT_IMAGE_ORDER,
          { imageIds },
          { params: { id: productId } },
        ),
      ),
    onSuccess: invalidate,
  });
}

export interface DeclareCertificationVariables {
  productId: string;
  body: DeclareCertificationBody;
}

/** A new certificate, `PENDING` until the platform verifies it (Q69). */
export function useDeclareProductCertification(): UseMutationResult<
  unknown,
  ApiError,
  DeclareCertificationVariables
> {
  const invalidate = useInvalidateCatalog();

  return useMutation<unknown, ApiError, DeclareCertificationVariables>({
    mutationFn: async ({ productId, body }) =>
      apiClient.post(VENDOR_CATALOG_ENDPOINTS.PRODUCT_CERTIFICATION_DECLARATION, body, {
        params: { id: productId },
      }),
    onSuccess: invalidate,
  });
}
