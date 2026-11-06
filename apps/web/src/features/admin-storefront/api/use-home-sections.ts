import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { ADMIN_STOREFRONT_ENDPOINTS } from '@/features/admin-storefront/endpoints';
import type {
  AdminHomeSection,
  CreateHomeSectionBody,
  UpdateHomeSectionBody,
} from '@/features/admin-storefront/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminStorefrontKeys } from './keys';

/*
 * `admin/home-sections` (Q39). The list is small and unpaginated: every section,
 * shown and hidden, in `sortOrder`. Each mutation is written out against its
 * literal path so the body type comes from the contract (same reasoning as
 * `use-banner-mutations.ts`), and every caller handles the error itself, so a
 * refusal is printed word for word (DR-0018 decision 9).
 */

export function useHomeSections(): UseQueryResult<AdminHomeSection[], ApiError> {
  return useQuery<AdminHomeSection[], ApiError>({
    queryKey: adminStorefrontKeys.sections,
    queryFn: () => apiClient.get(ADMIN_STOREFRONT_ENDPOINTS.HOME_SECTIONS),
  });
}

function useInvalidateSections(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: adminStorefrontKeys.sections });
  };
}

export interface SectionIdVariables {
  id: string;
}

export function useCreateHomeSection(): UseMutationResult<
  AdminHomeSection,
  ApiError,
  CreateHomeSectionBody
> {
  const invalidate = useInvalidateSections();
  return useMutation<AdminHomeSection, ApiError, CreateHomeSectionBody>({
    mutationFn: (body) => apiClient.post(ADMIN_STOREFRONT_ENDPOINTS.HOME_SECTIONS, body),
    onSuccess: invalidate,
  });
}

export interface UpdateHomeSectionVariables {
  id: string;
  body: UpdateHomeSectionBody;
}

export function useUpdateHomeSection(): UseMutationResult<
  AdminHomeSection,
  ApiError,
  UpdateHomeSectionVariables
> {
  const invalidate = useInvalidateSections();
  return useMutation<AdminHomeSection, ApiError, UpdateHomeSectionVariables>({
    mutationFn: ({ id, body }) =>
      apiClient.patch(ADMIN_STOREFRONT_ENDPOINTS.HOME_SECTION, body, { params: { id } }),
    onSuccess: invalidate,
  });
}

export interface SetSectionProductsVariables {
  id: string;
  productIds: string[];
}

/** Replaces the hand-picked list of a `CAROUSEL`, in the order given. */
export function useSetHomeSectionProducts(): UseMutationResult<
  AdminHomeSection,
  ApiError,
  SetSectionProductsVariables
> {
  const invalidate = useInvalidateSections();
  return useMutation<AdminHomeSection, ApiError, SetSectionProductsVariables>({
    mutationFn: ({ id, productIds }) =>
      apiClient.put(
        ADMIN_STOREFRONT_ENDPOINTS.HOME_SECTION_PRODUCTS,
        { productIds },
        { params: { id } },
      ),
    onSuccess: invalidate,
  });
}

/** "Hiển thị" (`449:27511`). */
export function usePublishHomeSection(): UseMutationResult<
  AdminHomeSection,
  ApiError,
  SectionIdVariables
> {
  const invalidate = useInvalidateSections();
  return useMutation<AdminHomeSection, ApiError, SectionIdVariables>({
    mutationFn: ({ id }) =>
      apiClient.post(ADMIN_STOREFRONT_ENDPOINTS.HOME_SECTION_PUBLICATION, undefined, {
        params: { id },
      }),
    onSuccess: invalidate,
  });
}

/** "Ẩn" (`449:25218`, `449:26899`). */
export function useUnpublishHomeSection(): UseMutationResult<
  AdminHomeSection,
  ApiError,
  SectionIdVariables
> {
  const invalidate = useInvalidateSections();
  return useMutation<AdminHomeSection, ApiError, SectionIdVariables>({
    mutationFn: ({ id }) =>
      apiClient.delete(ADMIN_STOREFRONT_ENDPOINTS.HOME_SECTION_PUBLICATION, { params: { id } }),
    onSuccess: invalidate,
  });
}

/** "Xóa" (`449:27205`): a hard delete, its product list with it. */
export function useDeleteHomeSection(): UseMutationResult<undefined, ApiError, SectionIdVariables> {
  const invalidate = useInvalidateSections();
  return useMutation<undefined, ApiError, SectionIdVariables>({
    mutationFn: async ({ id }) => {
      await apiClient.delete(ADMIN_STOREFRONT_ENDPOINTS.HOME_SECTION, { params: { id } });
      return undefined;
    },
    onSuccess: invalidate,
  });
}

/**
 * The "Thứ tự" arrows. The whole order goes up, so the server can refuse a
 * stale list instead of applying half a swap. The cache is updated from the
 * answer, which already is the list in its new order.
 */
export function useReorderHomeSections(): UseMutationResult<
  AdminHomeSection[],
  ApiError,
  string[]
> {
  const queryClient = useQueryClient();
  return useMutation<AdminHomeSection[], ApiError, string[]>({
    mutationFn: (sectionIds) =>
      apiClient.put(ADMIN_STOREFRONT_ENDPOINTS.HOME_SECTIONS_ORDER, { sectionIds }),
    onSuccess: (sections) => {
      queryClient.setQueryData(adminStorefrontKeys.sections, sections);
    },
    onError: async () => {
      await queryClient.invalidateQueries({ queryKey: adminStorefrontKeys.sections });
    },
  });
}
