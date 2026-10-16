import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { PROFILE_ENDPOINTS } from '@/features/profile/endpoints';
import type {
  CreateBankAccountPayload,
  CreatePaymentCardPayload,
  UserBankAccount,
  UserBanksData,
  UserPaymentCard,
} from '@/features/profile/types';
import { rawRequest, type ApiError } from '@/lib/http/client';

export const USER_BANKS_QUERY_KEY = ['user-banks'] as const;

export function useUserBanks(): UseQueryResult<UserBanksData, ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery<UserBanksData, ApiError>({
    queryKey: USER_BANKS_QUERY_KEY,
    queryFn: () => rawRequest<UserBanksData>(PROFILE_ENDPOINTS.BANKS, { method: 'GET' }),
    enabled: isAuthenticated,
    staleTime: 30 * 1000,
  });
}

export function useAddBankAccount(): UseMutationResult<
  UserBankAccount,
  ApiError,
  CreateBankAccountPayload
> {
  const queryClient = useQueryClient();

  return useMutation<UserBankAccount, ApiError, CreateBankAccountPayload>({
    mutationFn: (data) =>
      rawRequest<UserBankAccount>(PROFILE_ENDPOINTS.BANK_ACCOUNTS, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_BANKS_QUERY_KEY });
    },
  });
}

export function useSetDefaultBankAccount(): UseMutationResult<unknown, ApiError, string> {
  const queryClient = useQueryClient();

  return useMutation<unknown, ApiError, string>({
    mutationFn: (id) =>
      rawRequest<unknown>(`${PROFILE_ENDPOINTS.BANK_ACCOUNTS}/${id}/default`, {
        method: 'PUT',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_BANKS_QUERY_KEY });
    },
  });
}

export function useDeleteBankAccount(): UseMutationResult<unknown, ApiError, string> {
  const queryClient = useQueryClient();

  return useMutation<unknown, ApiError, string>({
    mutationFn: (id) =>
      rawRequest<unknown>(`${PROFILE_ENDPOINTS.BANK_ACCOUNTS}/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_BANKS_QUERY_KEY });
    },
  });
}

export function useAddPaymentCard(): UseMutationResult<
  UserPaymentCard,
  ApiError,
  CreatePaymentCardPayload
> {
  const queryClient = useQueryClient();

  return useMutation<UserPaymentCard, ApiError, CreatePaymentCardPayload>({
    mutationFn: (data) =>
      rawRequest<UserPaymentCard>(PROFILE_ENDPOINTS.CARDS, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_BANKS_QUERY_KEY });
    },
  });
}

export function useDeletePaymentCard(): UseMutationResult<unknown, ApiError, string> {
  const queryClient = useQueryClient();

  return useMutation<unknown, ApiError, string>({
    mutationFn: (id) =>
      rawRequest<unknown>(`${PROFILE_ENDPOINTS.CARDS}/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: USER_BANKS_QUERY_KEY });
    },
  });
}
