import { useQuery } from '@tanstack/react-query';

import type { components } from '@repo/api-contract';

import { PAYOUT_BANKS } from '@/features/vendor-onboarding/banks';
import { apiClient } from '@/lib/http/client';
import type { SelectOption } from '@/shared/ui';

type ProvinceSummary = components['schemas']['ProvinceSummaryListResponseDto']['data'][number];

/** An hour: the list of provinces changes by act of the National Assembly. */
const REFERENCE_STALE_TIME = 60 * 60 * 1000;

/*
 * `['provinces', undefined]` is the key the storefront already uses for the
 * same request, so the wizard reads the cache a shopper may have filled rather
 * than issuing a second fetch. The fetcher is duplicated instead of imported
 * from `features/home`: that feature's barrel pulls in the home page, and the
 * wizard chunk should not carry it.
 */
export function useProvinceOptions(): {
  options: readonly SelectOption[];
  isPending: boolean;
} {
  const query = useQuery<ProvinceSummary[]>({
    queryKey: ['provinces', undefined],
    queryFn: async () => {
      const data: ProvinceSummary[] = await apiClient.get('/api/v1/provinces');
      return data;
    },
    staleTime: REFERENCE_STALE_TIME,
  });

  return {
    // The stored value is the name, not the id: `pickup_address_province` is a
    // text column, and a courier label needs the words rather than a uuid.
    options: (query.data ?? []).map((province) => ({
      value: province.name,
      label: province.name,
    })),
    isPending: query.isPending,
  };
}

/** The payout banks, shaped for `datalist`. Static data, so no query. */
export const BANK_OPTIONS: readonly SelectOption[] = PAYOUT_BANKS.map((bank) => ({
  value: bank.code,
  label: bank.name,
}));
