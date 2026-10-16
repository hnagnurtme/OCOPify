import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import { apiClient, type ApiError } from '@/lib/http/client';

import { CART_QUERY_KEY } from './use-cart';
import { USER_ADDRESSES_QUERY_KEY } from './use-user-addresses';

export function useSetDefaultAddress(): UseMutationResult<unknown, ApiError, string> {
  const queryClient = useQueryClient();

  return useMutation<unknown, ApiError, string>({
    mutationFn: (addressId: string) =>
      apiClient.put(CART_ENDPOINTS.USER_ADDRESS_DEFAULT, undefined, {
        params: { id: addressId },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_ADDRESSES_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
    },
  });
}
