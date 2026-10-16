import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { VENDOR_APPLICATION_ENDPOINTS } from '@/features/vendor-onboarding/endpoints';
import type {
  ApplicationProduct,
  ProductDeclarationInput,
} from '@/features/vendor-onboarding/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorApplicationKeys } from './keys';

/**
 * Each OCOP certificate is a row on the server, not a line in a client-side
 * array.
 *
 * A cooperative may declare ten products; holding them in form state until
 * submit means one lost connection discards all ten. Every add, edit and
 * delete is its own call, so the list on screen is the list on the server.
 */

export function useAddProduct(
  applicationId: string | undefined,
): UseMutationResult<ApplicationProduct, ApiError, ProductDeclarationInput> {
  const queryClient = useQueryClient();

  return useMutation<ApplicationProduct, ApiError, ProductDeclarationInput>({
    mutationFn: (input) => {
      if (applicationId === undefined) throw new Error('No application to add a product to');
      return apiClient.post(VENDOR_APPLICATION_ENDPOINTS.PRODUCTS, input, {
        params: { id: applicationId },
      });
    },
    onSuccess: async () => {
      // The application carries `products`, so one invalidate is the whole
      // refresh; touching the admin list from here would be too wide.
      await queryClient.invalidateQueries({ queryKey: vendorApplicationKeys.mine() });
    },
  });
}

export function useUpdateProduct(
  applicationId: string | undefined,
): UseMutationResult<
  ApplicationProduct,
  ApiError,
  { productId: string; input: ProductDeclarationInput }
> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ productId, input }: { productId: string; input: ProductDeclarationInput }) => {
      if (applicationId === undefined) throw new Error('No application to update a product on');
      return apiClient.put(VENDOR_APPLICATION_ENDPOINTS.PRODUCT, input, {
        params: { id: applicationId, productId },
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: vendorApplicationKeys.mine() });
    },
  });
}

export function useDeleteProduct(
  applicationId: string | undefined,
): UseMutationResult<{ success: boolean }, ApiError, string> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (productId: string) => {
      if (applicationId === undefined) throw new Error('No application to delete a product from');
      return apiClient.delete(VENDOR_APPLICATION_ENDPOINTS.PRODUCT, {
        params: { id: applicationId, productId },
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: vendorApplicationKeys.mine() });
    },
  });
}
