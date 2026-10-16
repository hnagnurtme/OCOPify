import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { VENDOR_CATALOG_ENDPOINTS } from '@/features/vendor-catalog/endpoints';
import type { CategorySummary, ProvinceSummary } from '@/features/vendor-catalog/types';
import { apiClient } from '@/lib/http/client';
import type { SelectOption } from '@/shared/ui';

/** An hour: these lists change by decision of a ministry, not by the minute. */
const REFERENCE_STALE_TIME = 60 * 60 * 1000;

export interface CategoryOptions {
  options: readonly SelectOption[];
  /** Category id to its name, for printing a product's category in the panel. */
  nameById: ReadonlyMap<string, string>;
  isPending: boolean;
}

/**
 * The product categories, from the public endpoint the storefront already
 * calls — same query key, so the shop owner's browser reuses whatever the
 * storefront has cached rather than issuing a second request.
 */
export function useCategoryOptions(): CategoryOptions {
  const query = useQuery<CategorySummary[]>({
    queryKey: ['categories', undefined],
    queryFn: async () => apiClient.get(VENDOR_CATALOG_ENDPOINTS.CATEGORIES),
    staleTime: REFERENCE_STALE_TIME,
  });

  return useMemo(() => {
    const categories = query.data ?? [];

    return {
      // `value` is the id, because `CreateProductDto.categoryId` is a uuid —
      // unlike the onboarding wizard, which stores province and ward by name.
      options: categories.map((category) => ({ value: category.id, label: category.name })),
      nameById: new Map(categories.map((category) => [category.id, category.name])),
      isPending: query.isPending,
    };
  }, [query.data, query.isPending]);
}

export interface ProvinceOptions {
  options: readonly SelectOption[];
  /** Province id to its name, for printing a product's origin in the panel. */
  nameById: ReadonlyMap<string, string>;
  isPending: boolean;
}

/**
 * The provinces of origin.
 *
 * `value` is the uuid, because `CreateProductDto.originProvinceId` is a uuid.
 * That id only started crossing the wire with
 * [DR-0015](../../../../../docs/ai/decisions/0015-provincesummary-thieu-id.md):
 * `ProvinceSummary` used to carry `{ code, name, regionCode }` and nothing a
 * product could be filed against, which left this field unfillable from any
 * surface at all. The storefront's key is reused, same as the categories above.
 */
export function useProvinceOptions(): ProvinceOptions {
  const query = useQuery<ProvinceSummary[]>({
    queryKey: ['provinces', undefined],
    queryFn: async () => apiClient.get(VENDOR_CATALOG_ENDPOINTS.PROVINCES),
    staleTime: REFERENCE_STALE_TIME,
  });

  return useMemo(() => {
    const provinces = query.data ?? [];

    return {
      options: provinces.map((province) => ({ value: province.id, label: province.name })),
      nameById: new Map(provinces.map((province) => [province.id, province.name])),
      isPending: query.isPending,
    };
  }, [query.data, query.isPending]);
}
