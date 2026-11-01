import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { ADMIN_STOREFRONT_ENDPOINTS } from '@/features/admin-storefront/endpoints';
import { toBannerDetail } from '@/features/admin-storefront/normalize';
import type {
  AdminBannerDetail,
  CreateBannerBody,
  UpdateBannerBody,
} from '@/features/admin-storefront/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminStorefrontKeys } from './keys';

/*
 * Each mutation is written out against its literal path rather than through a
 * helper over a union of paths: the body type is derived from the path, and a
 * helper cannot resolve it without a cast (same reasoning as
 * `features/admin-products/api/use-admin-product-mutations.ts`).
 *
 * Errors are not handled here: every caller passes `onError` and prints the
 * problem document's `detail` word for word (DR-0018 decision 9).
 */

function useInvalidateBanners(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminStorefrontKeys.banners });
  };
}

export interface BannerIdVariables {
  id: string;
}

export function useCreateBanner(): UseMutationResult<
  AdminBannerDetail,
  ApiError,
  CreateBannerBody
> {
  const invalidate = useInvalidateBanners();
  return useMutation<AdminBannerDetail, ApiError, CreateBannerBody>({
    mutationFn: async (body) =>
      toBannerDetail(await apiClient.post(ADMIN_STOREFRONT_ENDPOINTS.BANNERS, body)),
    onSuccess: invalidate,
  });
}

export interface UpdateBannerVariables {
  id: string;
  body: UpdateBannerBody;
}

/** The API accepts an edit only while the banner is hidden (`DRAFT`). */
export function useUpdateBanner(): UseMutationResult<
  AdminBannerDetail,
  ApiError,
  UpdateBannerVariables
> {
  const invalidate = useInvalidateBanners();
  return useMutation<AdminBannerDetail, ApiError, UpdateBannerVariables>({
    mutationFn: async ({ id, body }) =>
      toBannerDetail(
        await apiClient.patch(ADMIN_STOREFRONT_ENDPOINTS.BANNER, body, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

/** "Hiển thị": `DRAFT → PUBLISHED`. */
export function usePublishBanner(): UseMutationResult<
  AdminBannerDetail,
  ApiError,
  BannerIdVariables
> {
  const invalidate = useInvalidateBanners();
  return useMutation<AdminBannerDetail, ApiError, BannerIdVariables>({
    mutationFn: async ({ id }) =>
      toBannerDetail(
        await apiClient.post(ADMIN_STOREFRONT_ENDPOINTS.BANNER_PUBLICATION, undefined, {
          params: { id },
        }),
      ),
    onSuccess: invalidate,
  });
}

/** "Ẩn": `PUBLISHED → DRAFT`. */
export function useUnpublishBanner(): UseMutationResult<
  AdminBannerDetail,
  ApiError,
  BannerIdVariables
> {
  const invalidate = useInvalidateBanners();
  return useMutation<AdminBannerDetail, ApiError, BannerIdVariables>({
    mutationFn: async ({ id }) =>
      toBannerDetail(
        await apiClient.delete(ADMIN_STOREFRONT_ENDPOINTS.BANNER_PUBLICATION, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

/** "Xóa": a soft delete to `ARCHIVED`; the row leaves the list. */
export function useArchiveBanner(): UseMutationResult<undefined, ApiError, BannerIdVariables> {
  const invalidate = useInvalidateBanners();
  return useMutation<undefined, ApiError, BannerIdVariables>({
    mutationFn: async ({ id }) => {
      await apiClient.delete(ADMIN_STOREFRONT_ENDPOINTS.BANNER, { params: { id } });
      return undefined;
    },
    onSuccess: invalidate,
  });
}
