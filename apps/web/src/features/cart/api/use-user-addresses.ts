import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { CART_ENDPOINTS } from '@/features/cart/endpoints';
import type { UpdateUserAddressInput, UserAddressResponse } from '@/features/cart/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { CART_QUERY_KEY } from './use-cart';

export const USER_ADDRESSES_QUERY_KEY = ['user-addresses'] as const;

export function useUserAddresses(): UseQueryResult<UserAddressResponse[], ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery<UserAddressResponse[], ApiError>({
    queryKey: USER_ADDRESSES_QUERY_KEY,
    queryFn: () => apiClient.get(CART_ENDPOINTS.USER_ADDRESSES),
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
  });
}

export function useUpdateUserAddress(): UseMutationResult<
  UserAddressResponse,
  ApiError,
  { id: string; data: UpdateUserAddressInput }
> {
  const queryClient = useQueryClient();

  return useMutation<UserAddressResponse, ApiError, { id: string; data: UpdateUserAddressInput }>({
    mutationFn: ({ id, data }) =>
      apiClient.patch(CART_ENDPOINTS.USER_ADDRESS_BY_ID, data, { params: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_ADDRESSES_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
    },
  });
}

export function useDeleteUserAddress(): UseMutationResult<unknown, ApiError, string> {
  const queryClient = useQueryClient();

  return useMutation<unknown, ApiError, string>({
    mutationFn: (id: string) =>
      apiClient.delete(CART_ENDPOINTS.USER_ADDRESS_BY_ID, { params: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_ADDRESSES_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
    },
  });
}

export function useSetDefaultUserAddress(): UseMutationResult<unknown, ApiError, string> {
  const queryClient = useQueryClient();

  return useMutation<unknown, ApiError, string>({
    mutationFn: (id: string) =>
      apiClient.put(CART_ENDPOINTS.USER_ADDRESS_DEFAULT, undefined, { params: { id } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_ADDRESSES_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: CART_QUERY_KEY });
    },
  });
}
