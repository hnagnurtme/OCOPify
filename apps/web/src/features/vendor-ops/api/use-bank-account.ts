import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { VENDOR_OPS_ENDPOINTS } from '@/features/vendor-ops/endpoints';
import {
  toBankAccountState,
  toBankAccountView,
  toPendingBankChange,
} from '@/features/vendor-ops/normalize';
import type {
  BankAccountState,
  BankAccountView,
  BankSummary,
  PendingBankChange,
  RequestBankChangeBody,
} from '@/features/vendor-ops/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorOpsKeys } from './keys';

/** An hour, as `useBankOptions` in vendor-onboarding: the list changes by merger. */
const BANKS_STALE_TIME = 60 * 60 * 1000;

/**
 * The payout account and the change waiting for its OTP, in one read.
 *
 * Readable by every member of the shop; the number arrives already masked.
 */
export function useBankAccount(): UseQueryResult<BankAccountState, ApiError> {
  return useQuery<BankAccountState, ApiError>({
    queryKey: vendorOpsKeys.bankAccount,
    queryFn: async () => toBankAccountState(await apiClient.get(VENDOR_OPS_ENDPOINTS.BANK_ACCOUNT)),
  });
}

/**
 * The bank catalogue, read under the `['banks']` key vendor-onboarding uses.
 * Its own hook because the onboarding hook is not exported from that feature
 * and returns names, where this form needs the code (plan/11 §2).
 */
export function useBankCatalogue(): UseQueryResult<BankSummary[], ApiError> {
  return useQuery<BankSummary[], ApiError>({
    queryKey: vendorOpsKeys.banks,
    queryFn: async () => {
      const data: BankSummary[] = await apiClient.get(VENDOR_OPS_ENDPOINTS.BANKS);
      return data;
    },
    staleTime: BANKS_STALE_TIME,
  });
}

function useBankAccountInvalidation(): () => Promise<void> {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: vendorOpsKeys.bankAccount });
}

function requirePending(value: unknown): PendingBankChange {
  const pending = toPendingBankChange(value);
  if (pending === null) throw new Error('Unexpected bank change response');
  return pending;
}

export function useRequestBankChange(): UseMutationResult<
  PendingBankChange,
  ApiError,
  RequestBankChangeBody
> {
  const invalidate = useBankAccountInvalidation();
  return useMutation<PendingBankChange, ApiError, RequestBankChangeBody>({
    mutationFn: async (body) =>
      requirePending(await apiClient.post(VENDOR_OPS_ENDPOINTS.BANK_CHANGE_REQUEST, body)),
    onSuccess: invalidate,
  });
}

export function useResendBankOtp(): UseMutationResult<PendingBankChange, ApiError, undefined> {
  const invalidate = useBankAccountInvalidation();
  return useMutation<PendingBankChange, ApiError, undefined>({
    mutationFn: async () =>
      requirePending(await apiClient.post(VENDOR_OPS_ENDPOINTS.BANK_CHANGE_OTP)),
    onSuccess: invalidate,
  });
}

/**
 * A wrong code leaves the cache alone: the pending change is still there and
 * the server's message is what the form shows.
 */
export function useVerifyBankChange(): UseMutationResult<BankAccountView, ApiError, string> {
  const invalidate = useBankAccountInvalidation();
  return useMutation<BankAccountView, ApiError, string>({
    mutationFn: async (otp) => {
      const raw = await apiClient.post(VENDOR_OPS_ENDPOINTS.BANK_CHANGE_VERIFICATION, { otp });
      const active = toBankAccountView(raw.active);
      if (active === null) throw new Error('Unexpected bank verification response');
      return active;
    },
    onSuccess: invalidate,
  });
}

export function useCancelBankChange(): UseMutationResult<undefined, ApiError, undefined> {
  const invalidate = useBankAccountInvalidation();
  return useMutation<undefined, ApiError, undefined>({
    mutationFn: async () => {
      await apiClient.delete(VENDOR_OPS_ENDPOINTS.BANK_CHANGE_REQUEST);
      return undefined;
    },
    onSuccess: invalidate,
  });
}
