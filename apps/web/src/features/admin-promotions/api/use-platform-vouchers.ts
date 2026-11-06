import { keepPreviousData, useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_PROMOTION_ENDPOINTS } from '@/features/admin-promotions/endpoints';
import { toPlatformVoucher, toPlatformVoucherStats } from '@/features/admin-promotions/normalize';
import type {
  PlatformVoucherList,
  PlatformVoucherListParams,
  PlatformVoucherQuery,
  PlatformVoucherStats,
} from '@/features/admin-promotions/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminPromotionKeys } from './keys';

/**
 * The platform's vouchers, one page at a time.
 *
 * `getEnvelope`, not `get`: `meta` is a sibling of `data` and carries the page
 * count. `keepPreviousData` lets `DataTable` show `reloading` instead of
 * blanking the rows when the state filter changes.
 */
export function usePlatformVouchers(
  query: PlatformVoucherQuery,
): UseQueryResult<PlatformVoucherList, ApiError> {
  return useQuery<PlatformVoucherList, ApiError>({
    queryKey: adminPromotionKeys.list(query),
    queryFn: async () => {
      const params: PlatformVoucherListParams = {
        page: query.page,
        limit: query.limit,
        ...(query.state === undefined ? {} : { state: query.state }),
      };
      const envelope = await apiClient.getEnvelope(ADMIN_PROMOTION_ENDPOINTS.VOUCHERS, {
        params,
      });
      return { items: envelope.data.map(toPlatformVoucher), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

/**
 * The three tiles for one month (`YYYY-MM`, Vietnam time). The page asks for the
 * selected month and the one before it; the second answer is only the baseline
 * of the "so với tháng trước" comparison.
 */
export function usePlatformVoucherStats(
  month: string,
): UseQueryResult<PlatformVoucherStats, ApiError> {
  return useQuery<PlatformVoucherStats, ApiError>({
    queryKey: adminPromotionKeys.stats(month),
    queryFn: async () =>
      toPlatformVoucherStats(
        await apiClient.get(ADMIN_PROMOTION_ENDPOINTS.STATS, { params: { month } }),
      ),
  });
}
