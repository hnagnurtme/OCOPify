import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { CreateUserAddressInput, UserAddressResponse } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { CART_QUERY_KEY } from './use-cart';
import { USER_ADDRESSES_QUERY_KEY } from './use-user-addresses';

export function useCreateUserAddress(): UseMutationResult<
  UserAddressResponse,
  ApiError,
  CreateUserAddressInput
> {
  const queryClient = useQueryClient();

  return useMutation<UserAddressResponse, ApiError, CreateUserAddressInput>({
    mutationFn: (body: CreateUserAddressInput) =>
      apiClient.post(CART_ENDPOINTS.USER_ADDRESSES, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_ADDRESSES_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
    },
  });
}
