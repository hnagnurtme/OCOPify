import type {
  AdminCertificationTab,
  SupportTicketCategory,
  VendorVoucherQuery,
} from '@/features/vendor-ops/types';

/**
 * Query keys as factories (rule 04 §D3), one root per surface.
 *
 * Separate roots on purpose: saving a voucher must not refetch the review
 * list, and the certificate band must not go stale because a ticket changed
 * status.
 */
export const vendorOpsKeys = {
  vouchers: ['vendor-vouchers'] as const,
  voucherList: (query: VendorVoucherQuery) => [...vendorOpsKeys.vouchers, query] as const,

  profile: ['vendor-profile'] as const,

  reviews: ['vendor-reviews'] as const,
  reviewList: (query: Record<string, unknown>) => [...vendorOpsKeys.reviews, query] as const,

  certifications: ['vendor-certifications'] as const,
  certificationList: (query: Record<string, unknown>) =>
    [...vendorOpsKeys.certifications, query] as const,

  adminCertifications: ['admin-vendor-certifications'] as const,
  adminCertificationList: (tab: AdminCertificationTab, page: number) =>
    [...vendorOpsKeys.adminCertifications, tab, page] as const,

  tickets: ['vendor-support-tickets'] as const,
  ticketList: (categories: readonly SupportTicketCategory[], page: number) =>
    [...vendorOpsKeys.tickets, categories, page] as const,
  ticketDetail: (id: string) => [...vendorOpsKeys.tickets, 'detail', id] as const,
} as const;
