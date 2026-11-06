import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { rawRequest, type ApiError } from '@/lib/http/client';

/**
 * The accounts the buyer saved in their profile, for the refund form to offer.
 *
 * Same endpoint and query key as the profile's own bank list, so the two share
 * one cache entry; it is restated here because a feature may not import another
 * one's internals (rule 04 §A2). The server keeps only the masked number and
 * the last four digits, never the full one.
 */
export interface SavedBankAccount {
  id: string;
  bankCode: string;
  bankName: string;
  accountNumberMasked: string;
  last4: string;
  accountHolderName: string;
  isDefault: boolean;
}

export function useSavedBankAccounts(): UseQueryResult<
  { bankAccounts: SavedBankAccount[] },
  ApiError
> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery<{ bankAccounts: SavedBankAccount[] }, ApiError>({
    queryKey: ['user-banks'],
    queryFn: () => rawRequest('/api/v1/user-profile/banks', { method: 'GET' }),
    enabled: isAuthenticated,
    staleTime: 30 * 1000,
  });
}
