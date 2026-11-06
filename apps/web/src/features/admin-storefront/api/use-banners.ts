import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_STOREFRONT_ENDPOINTS } from '@/features/admin-storefront/endpoints';
import { toBannerDetail, toBannerSummary } from '@/features/admin-storefront/normalize';
import type { AdminBannerDetail, AdminBannerList } from '@/features/admin-storefront/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminStorefrontKeys } from './keys';

/**
 * The API's page ceiling. The storefront carousel shows at most ten published
 * banners (`findActivePublicBanners`), so one page of a hundred is the whole
 * working set; the grid has no pager.
 */
const BANNER_PAGE_LIMIT = 100;

/** Every non-archived `HOME_HERO` banner, shown and hidden alike. */
export function useAdminBanners(): UseQueryResult<AdminBannerList, ApiError> {
  return useQuery<AdminBannerList, ApiError>({
    queryKey: adminStorefrontKeys.banners,
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(ADMIN_STOREFRONT_ENDPOINTS.BANNERS, {
        params: { placement: 'HOME_HERO', page: 1, limit: BANNER_PAGE_LIMIT },
      });
      return { items: envelope.data.map(toBannerSummary), meta: envelope.meta };
    },
  });
}

/**
 * The fields the list does not carry — description, mobile image, CTA — read
 * when the edit dialog opens.
 */
export function useAdminBannerDetail(
  id: string | undefined,
): UseQueryResult<AdminBannerDetail, ApiError> {
  return useQuery<AdminBannerDetail, ApiError>({
    queryKey: adminStorefrontKeys.bannerDetail(id ?? ''),
    queryFn: async () => {
      if (id === undefined) throw new Error('No banner to read');
      return toBannerDetail(
        await apiClient.get(ADMIN_STOREFRONT_ENDPOINTS.BANNER, { params: { id } }),
      );
    },
    enabled: id !== undefined,
  });
}
