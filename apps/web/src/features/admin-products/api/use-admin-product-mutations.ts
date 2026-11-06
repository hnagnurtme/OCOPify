import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { ADMIN_PRODUCT_ENDPOINTS } from '@/features/admin-products/endpoints';
import { toAdminProductDetail } from '@/features/admin-products/normalize';
import type {
  AdminProductDetail,
  RejectProductBody,
  UpdateAdminProductBody,
} from '@/features/admin-products/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminProductKeys } from './keys';

/**
 * Every write invalidates the whole `admin-products` key, not just the row it
 * touched. The reason is the tabs: publishing moves a row out of `Chờ duyệt`
 * and into `Đang bán`, and a narrower invalidation leaves it visible in a queue
 * it no longer belongs to — the one thing a review queue must not do.
 *
 * The mutations are written out one by one rather than through a shared
 * helper taking a path: the request body type is derived from the literal path,
 * and a helper over a union of paths cannot resolve it — which is exactly how an
 * `as never` gets into a mutation and unties the client from the contract.
 */
function useInvalidateAdminProducts(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminProductKeys.all });
  };
}

export interface ProductIdVariables {
  id: string;
}

/**
 * `Duyệt hiển thị`: the platform's act and nobody else's (DR-0012 Q7).
 *
 * The service checks seven conditions before it writes, and answers 422 with a
 * sentence naming the one that failed. That sentence reaches the screen
 * unedited — `ApiError.message` is `problem.detail` — because "could not
 * publish" would throw away the whole point of the seven checks (DR-0018).
 */
export function usePublishProduct(): UseMutationResult<
  AdminProductDetail,
  ApiError,
  ProductIdVariables
> {
  const invalidate = useInvalidateAdminProducts();

  return useMutation<AdminProductDetail, ApiError, ProductIdVariables>({
    mutationFn: async ({ id }) =>
      toAdminProductDetail(
        await apiClient.post(ADMIN_PRODUCT_ENDPOINTS.PUBLICATION, undefined, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

/** `Khoá / Gỡ hiển thị`: `PUBLISHED → DRAFT`. Variants and stock are untouched. */
export function useUnpublishProduct(): UseMutationResult<
  AdminProductDetail,
  ApiError,
  ProductIdVariables
> {
  const invalidate = useInvalidateAdminProducts();

  return useMutation<AdminProductDetail, ApiError, ProductIdVariables>({
    mutationFn: async ({ id }) =>
      toAdminProductDetail(
        await apiClient.delete(ADMIN_PRODUCT_ENDPOINTS.PUBLICATION, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

export interface RejectProductVariables {
  id: string;
  body: RejectProductBody;
}

/**
 * `Từ chối`: `PENDING_REVIEW → DRAFT` with the reasons kept (Q37). The API
 * answers 409 when the product is no longer waiting for review — another
 * reviewer got there first — and that sentence reaches the screen unedited,
 * like a refused publication.
 */
export function useRejectProduct(): UseMutationResult<
  AdminProductDetail,
  ApiError,
  RejectProductVariables
> {
  const invalidate = useInvalidateAdminProducts();

  return useMutation<AdminProductDetail, ApiError, RejectProductVariables>({
    mutationFn: async ({ id, body }) =>
      toAdminProductDetail(
        await apiClient.post(ADMIN_PRODUCT_ENDPOINTS.REJECTION, body, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

/** `Lưu kho`: a soft delete to `ARCHIVED`, offered only from the detail panel. */
export function useArchiveProduct(): UseMutationResult<
  AdminProductDetail,
  ApiError,
  ProductIdVariables
> {
  const invalidate = useInvalidateAdminProducts();

  return useMutation<AdminProductDetail, ApiError, ProductIdVariables>({
    mutationFn: async ({ id }) =>
      toAdminProductDetail(
        await apiClient.delete(ADMIN_PRODUCT_ENDPOINTS.PRODUCT, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

export interface UpdateAdminProductVariables {
  id: string;
  body: UpdateAdminProductBody;
}

/**
 * The editorial write: `isFeatured` and `featuredSortOrder`. The vendor surface
 * only prints those two (DR-0014 decision 14), and this is the one place they
 * can be set — which is what makes that rule hold.
 */
export function useUpdateAdminProduct(): UseMutationResult<
  AdminProductDetail,
  ApiError,
  UpdateAdminProductVariables
> {
  const invalidate = useInvalidateAdminProducts();

  return useMutation<AdminProductDetail, ApiError, UpdateAdminProductVariables>({
    mutationFn: async ({ id, body }) =>
      toAdminProductDetail(
        await apiClient.patch(ADMIN_PRODUCT_ENDPOINTS.PRODUCT, body, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

export interface ProductImageVariables {
  /** The `product_images` row, not the media asset. */
  imageId: string;
}

/**
 * Both image moves answer with the product's detail, so the detail cache is
 * written from the response — the open page shows the new label without a
 * second read — and everything else under `admin-products` (the queue, the
 * product lists) is invalidated.
 */
function useSettleImageMove(): (detail: AdminProductDetail) => Promise<void> {
  const queryClient = useQueryClient();
  return async (detail) => {
    queryClient.setQueryData(adminProductKeys.detail(detail.id), detail);
    await queryClient.invalidateQueries({ queryKey: adminProductKeys.all });
  };
}

/**
 * `Duyệt ảnh`: `PENDING → PUBLISHED`. 409 when another reviewer already
 * moved the image; the sentence reaches the screen unedited.
 */
export function useApproveProductImage(): UseMutationResult<
  AdminProductDetail,
  ApiError,
  ProductImageVariables
> {
  const settle = useSettleImageMove();

  return useMutation<AdminProductDetail, ApiError, ProductImageVariables>({
    mutationFn: async ({ imageId }) =>
      toAdminProductDetail(
        await apiClient.post(ADMIN_PRODUCT_ENDPOINTS.IMAGE_APPROVAL, undefined, {
          params: { id: imageId },
        }),
      ),
    onSuccess: settle,
  });
}

/**
 * `Từ chối ảnh`: `PENDING → REJECTED`, no reason kept (Q67). The file is
 * deleted from the bucket after commit; the row stays so the shop sees the label.
 */
export function useRejectProductImage(): UseMutationResult<
  AdminProductDetail,
  ApiError,
  ProductImageVariables
> {
  const settle = useSettleImageMove();

  return useMutation<AdminProductDetail, ApiError, ProductImageVariables>({
    mutationFn: async ({ imageId }) =>
      toAdminProductDetail(
        await apiClient.post(ADMIN_PRODUCT_ENDPOINTS.IMAGE_REJECTION, undefined, {
          params: { id: imageId },
        }),
      ),
    onSuccess: settle,
  });
}
