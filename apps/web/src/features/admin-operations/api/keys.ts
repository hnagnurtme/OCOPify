import type {
  CertificationExpiryQuery,
  VendorOperationsQuery,
} from '@/features/admin-operations/types';

/**
 * Query keys as a factory (rule 04 §D3). Two roots, one per page: nothing on
 * one page invalidates the other, and the lock action of phase 4 will only
 * need to reach `vendorOperations.all`.
 */
export const adminOperationsKeys = {
  vendorOperations: {
    all: ['admin-operations', 'vendor-operations'] as const,
    list: (query: VendorOperationsQuery) =>
      [...adminOperationsKeys.vendorOperations.all, 'list', query] as const,
    stats: () => [...adminOperationsKeys.vendorOperations.all, 'stats'] as const,
  },
  certifications: {
    all: ['admin-operations', 'certification-expiries'] as const,
    list: (query: CertificationExpiryQuery) =>
      [...adminOperationsKeys.certifications.all, 'list', query] as const,
    stats: () => [...adminOperationsKeys.certifications.all, 'stats'] as const,
  },
} as const;
