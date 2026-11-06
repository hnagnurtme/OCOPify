import type { VendorOrderQuery } from '@/features/vendor-orders/types';

/**
 * Query keys as a factory (rule 04 §D3), two roots.
 *
 * The counters have a root of their own so that one `invalidate` after a step
 * refreshes both the rows and the tab badges, while a plain page change does
 * not re-ask for a count that did not move.
 */
export const vendorOrdersKeys = {
  all: ['vendor-orders'] as const,
  list: (query: VendorOrderQuery, vendorId?: string) =>
    vendorId === undefined
      ? ([...vendorOrdersKeys.all, query] as const)
      : ([...vendorOrdersKeys.all, 'admin', vendorId, query] as const),
  detail: (subOrderCode: string) => [...vendorOrdersKeys.all, 'detail', subOrderCode] as const,
  stats: ['vendor-order-stats'] as const,
  statsFor: (vendorId: string) => ['vendor-order-stats', 'admin', vendorId] as const,
} as const;
