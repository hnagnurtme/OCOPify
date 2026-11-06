import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { ADMIN_DASHBOARD_ENDPOINTS } from '@/features/admin-dashboard/endpoints';
import type {
  DashboardQueueCounts,
  VendorApplicationQueueStats,
  VendorOperationsStats,
} from '@/features/admin-dashboard/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { adminDashboardKeys } from './keys';

/*
 * The counts behind "Cảnh báo cần xử lý" and the product tile. Each one is read
 * from the module that owns it, with this feature's own hook: plan §3.1 keeps
 * the queue counts out of `summary`, and plan §5 forbids importing the hooks of
 * `admin-products`, `compliance-review` or `vendor-ops` for them.
 *
 * `limit=1`: only `meta.total` is wanted; the one row is discarded.
 */

/** `GET admin/products?status=…&limit=1` → `meta.total`. */
export function useProductCount(
  status: 'PENDING_REVIEW' | 'PUBLISHED',
): UseQueryResult<number, ApiError> {
  return useQuery<number, ApiError>({
    queryKey: adminDashboardKeys.productCount(status),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(ADMIN_DASHBOARD_ENDPOINTS.PRODUCTS, {
        params: { status, page: 1, limit: 1 },
      });
      return envelope.meta.total;
    },
  });
}

/** Shops by discipline level over the server's default 30-day window. */
export function useVendorOperationsStats(): UseQueryResult<VendorOperationsStats, ApiError> {
  return useQuery<VendorOperationsStats, ApiError>({
    queryKey: adminDashboardKeys.vendorOperations(),
    queryFn: async () => apiClient.get(ADMIN_DASHBOARD_ENDPOINTS.VENDOR_OPERATIONS_STATS),
  });
}

export function useVendorApplicationStats(): UseQueryResult<VendorApplicationQueueStats, ApiError> {
  return useQuery<VendorApplicationQueueStats, ApiError>({
    queryKey: adminDashboardKeys.applications(),
    queryFn: async () => apiClient.get(ADMIN_DASHBOARD_ENDPOINTS.VENDOR_APPLICATION_STATS),
  });
}

/** Facility certificates a shop submitted and nobody has verified yet. */
export function usePendingCertificationCount(): UseQueryResult<number, ApiError> {
  return useQuery<number, ApiError>({
    queryKey: adminDashboardKeys.certifications(),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(
        ADMIN_DASHBOARD_ENDPOINTS.VENDOR_CERTIFICATIONS,
        { params: { status: 'PENDING', page: 1, limit: 1 } },
      );
      return envelope.meta.total;
    },
  });
}

export interface QueueCountsResult {
  counts: DashboardQueueCounts;
  isPending: boolean;
  /** Every source failed: the card says so instead of claiming "nothing to do". */
  isError: boolean;
  refetch: () => void;
}

/** The four sources folded into one object; a failed source reads as unknown. */
export function useQueueCounts(): QueueCountsResult {
  const products = useProductCount('PENDING_REVIEW');
  const operations = useVendorOperationsStats();
  const applications = useVendorApplicationStats();
  const certifications = usePendingCertificationCount();
  const sources = [products, operations, applications, certifications];

  return {
    counts: {
      pendingProducts: products.data ?? null,
      violatingVendors: operations.data?.counts.VIOLATION ?? null,
      violationAboveBps: operations.data?.thresholds.violationAboveBps ?? null,
      awaitingApplications: applications.data?.awaitingReview ?? null,
      overdueApplications: applications.data?.overdue ?? null,
      pendingCertifications: certifications.data ?? null,
    },
    isPending: sources.some((source) => source.isPending),
    isError: sources.every((source) => source.isError),
    refetch: () => {
      for (const source of sources) void source.refetch();
    },
  };
}
