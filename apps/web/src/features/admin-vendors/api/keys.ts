import type { AdminVendorQuery } from '@/features/admin-vendors/types';

/**
 * Query keys as a factory (rule 04 §D3). Every write invalidates `all`, one
 * prefix, so a save sweeps the list under every filter, the open detail and the
 * three counts: a status change moves a row between all three.
 */
export const adminVendorKeys = {
  all: ['admin-vendors'] as const,
  list: (query: AdminVendorQuery) => [...adminVendorKeys.all, 'list', query] as const,
  detail: (id: string) => [...adminVendorKeys.all, 'detail', id] as const,
  counts: () => [...adminVendorKeys.all, 'counts'] as const,
} as const;
