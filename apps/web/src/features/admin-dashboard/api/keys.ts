import type { DashboardPeriodRange } from '@/features/admin-dashboard/types';

/**
 * Query keys as factories (rule 04 §D3). The queue counts sit under their own
 * root: they do not depend on the period, so changing it must not refetch them.
 */
export const adminDashboardKeys = {
  all: ['admin-dashboard'] as const,
  summary: (range: DashboardPeriodRange) => [...adminDashboardKeys.all, 'summary', range] as const,
  series: (range: DashboardPeriodRange) => [...adminDashboardKeys.all, 'series', range] as const,
  analytics: (range: DashboardPeriodRange) =>
    [...adminDashboardKeys.all, 'analytics', range] as const,

  queues: ['admin-dashboard-queues'] as const,
  productCount: (status: string) => [...adminDashboardKeys.queues, 'products', status] as const,
  vendorOperations: () => [...adminDashboardKeys.queues, 'vendor-operations'] as const,
  applications: () => [...adminDashboardKeys.queues, 'applications'] as const,
  certifications: () => [...adminDashboardKeys.queues, 'certifications'] as const,
} as const;
