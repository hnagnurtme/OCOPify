import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { components } from '@repo/api-contract';

import { apiClient } from '@/lib/http/client';
import type { SelectOption } from '@/shared/ui';

type ProvinceSummary = components['schemas']['ProvinceSummaryListResponseDto']['data'][number];
type WardSummary = components['schemas']['WardSummaryListResponseDto']['data'][number];

/** An hour: these lists change by act of the National Assembly or by merger. */
const REFERENCE_STALE_TIME = 60 * 60 * 1000;

export interface ProvinceOptions {
  options: readonly SelectOption[];
  /** Province name to its code, because the ward endpoint filters by code. */
  codeByName: ReadonlyMap<string, string>;
  /**
   * The catalogue name for a value already stored on the profile, or `''` when
   * the catalogue has no such province.
   */
  canonicalNameOf: (storedName: string) => string;
  isPending: boolean;
}

/**
 * Compares two spellings of one province.
 *
 * The catalogue writes the administrative form — `Tỉnh Trà Vinh`,
 * `Thành phố Đà Nẵng` — while the shop rows carry the bare name the crawl
 * collected, `Trà Vinh`. Matching on the raw string would show the select as
 * empty for every shop that already has an address, so the prefix and the case
 * are dropped on both sides before comparing.
 */
function provinceKey(name: string): string {
  return name
    .replace(/^(?:tỉnh|thành phố|tp\.?)\s+/iu, '')
    .trim()
    .toLocaleLowerCase('vi');
}

/*
 * `['provinces', undefined]` and `['wards', code]` are the keys the storefront
 * and the application wizard already use for the same two requests, so a shop
 * that has just filled in its application reads the cache instead of fetching
 * the 34 provinces again. The fetchers are copied rather than imported from
 * `features/vendor-onboarding`: its barrel exports the wizard pages, and this
 * chunk should not carry them (rule 04 §A2).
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
    // The payload is only trusted once it is a list: a reply of another shape
    // must leave the control empty, not throw inside the render.
    const provinces = Array.isArray(query.data) ? query.data : [];

    const canonicalByKey = new Map(
      provinces.map((province) => [provinceKey(province.name), province.name]),
    );

    return {
      // The stored value is the name, not the code: `address_province` is a
      // text column, and a courier label needs the words rather than a code.
      options: provinces.map((province) => ({ value: province.name, label: province.name })),
      codeByName: new Map(provinces.map((province) => [province.name, province.code])),
      canonicalNameOf: (storedName: string) =>
        storedName === '' ? '' : (canonicalByKey.get(provinceKey(storedName)) ?? ''),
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
 * Takes the province *name*, because that is what the profile stores, and
 * resolves it to the code the endpoint filters by. Without a province there is
 * no request: roughly 3,300 wards nationwide is a payload with no use, and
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
    const wards = Array.isArray(query.data) ? query.data : [];

    return {
      // The ward is stored by name too, for the same reason as the province.
      options: wards.map((ward) => ({ value: ward.name, label: ward.name })),
      isPending: query.isPending,
      isEnabled: provinceCode !== undefined,
    };
  }, [query.data, query.isPending, provinceCode]);
}
