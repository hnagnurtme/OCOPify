import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { components } from '@repo/api-contract';

import { apiClient } from '@/lib/http/client';
import type { SelectOption } from '@/shared/ui';

type ProvinceSummary = components['schemas']['ProvinceSummaryListResponseDto']['data'][number];
type WardSummary = components['schemas']['WardSummaryListResponseDto']['data'][number];
type BankSummary = components['schemas']['BankSummaryListResponseDto']['data'][number];

/** An hour: these lists change by act of the National Assembly or by merger. */
const REFERENCE_STALE_TIME = 60 * 60 * 1000;

export interface ProvinceOptions {
  options: readonly SelectOption[];
  /** Province name to its code, because the ward endpoint filters by code. */
  codeByName: ReadonlyMap<string, string>;
  isPending: boolean;
}

/*
 * `['provinces', undefined]` is the key the storefront already uses for the
 * same request, so the wizard reads the cache a shopper may have filled rather
 * than issuing a second fetch. The fetcher is duplicated instead of imported
 * from `features/home`: that feature's barrel pulls in the home page, and the
 * wizard chunk should not carry it.
 */
export function useProvinceOptions(): ProvinceOptions {
  const query = useQuery<ProvinceSummary[]>({
    queryKey: ['provinces', undefined],
    queryFn: async () => {
      const data: ProvinceSummary[] = await apiClient.get('/api/v1/provinces');
      return data;
    },
    staleTime: REFERENCE_STALE_TIME,
  });

  return useMemo(() => {
    const provinces = query.data ?? [];

    return {
      // The stored value is the name, not the id: `pickup_address_province` is
      // a text column, and a courier label needs the words rather than a uuid.
      options: provinces.map((province) => ({ value: province.name, label: province.name })),
      codeByName: new Map(provinces.map((province) => [province.name, province.code])),
      isPending: query.isPending,
    };
  }, [query.data, query.isPending]);
}

export interface WardOptions {
  options: readonly SelectOption[];
  isPending: boolean;
  /** False until a province is chosen; the control stays disabled until then. */
  isEnabled: boolean;
}

/**
 * The wards of one province.
 *
 * Takes the province *name*, because that is what the application row stores,
 * and resolves it to the code the endpoint filters by. Without a province there
 * is no request: roughly 3,300 wards nationwide is a payload with no use, and
 * `GET /api/v1/wards` requires `provinceCode` for the same reason.
 */
export function useWardOptions(
  provinceName: string,
  codeByName: ReadonlyMap<string, string>,
): WardOptions {
  const provinceCode = provinceName === '' ? undefined : codeByName.get(provinceName);

  const query = useQuery<WardSummary[]>({
    queryKey: ['wards', provinceCode],
    queryFn: async () => {
      const data: WardSummary[] = await apiClient.get('/api/v1/wards', {
        params: { provinceCode: provinceCode ?? '' },
      });
      return data;
    },
    enabled: provinceCode !== undefined,
    staleTime: REFERENCE_STALE_TIME,
  });

  return useMemo(() => {
    const wards = query.data ?? [];

    return {
      // The ward is stored by name too, for the same reason as the province.
      options: wards.map((ward) => ({ value: ward.name, label: ward.name })),
      isPending: query.isPending,
      isEnabled: provinceCode !== undefined,
    };
  }, [query.data, query.isPending, provinceCode]);
}

export interface BankOptions {
  options: readonly SelectOption[];
  /** Bank name to its code, so the form can send `bankCode` with `bankName`. */
  codeByName: ReadonlyMap<string, string>;
  isPending: boolean;
}

/**
 * The payout banks, from the API rather than from a constant in this bundle.
 *
 * The list changes by merger and by rename, and a bank that stops accepting
 * transfers has to be switchable off without a web deploy — which is why it is
 * a table and an endpoint now (docs/ai/decisions/0003-danh-muc-ngan-hang-nhan-tien.md).
 */
export function useBankOptions(): BankOptions {
  const query = useQuery<BankSummary[]>({
    queryKey: ['banks'],
    queryFn: async () => {
      const data: BankSummary[] = await apiClient.get('/api/v1/banks');
      return data;
    },
    staleTime: REFERENCE_STALE_TIME,
  });

  return useMemo(() => {
    const banks = query.data ?? [];

    return {
      /*
       * `value` is the registered name, which is what `bank_name` stores and
       * what a transfer has to be addressed to. The code travels separately in
       * `bankCode`, resolved through the map below — the previous version put
       * the code in `value` and sent it into the name column.
       */
      options: banks.map((bank) => ({ value: bank.name, label: bank.name })),
      codeByName: new Map(banks.map((bank) => [bank.name, bank.code])),
      isPending: query.isPending,
    };
  }, [query.data, query.isPending]);
}
