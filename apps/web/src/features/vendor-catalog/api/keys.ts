import type { VendorProductQuery } from '@/features/vendor-catalog/types';

/**
 * Query keys as a factory (rule 04 §D3), same shape as
 * `features/compliance-review/api/keys.ts`.
 *
 * The list key carries the whole filter object, so changing a tab is a new
 * query rather than a mutation of an old one — and one `invalidate` on `all`
 * after a batch of stock edits reaches every filter combination on screen.
 *
 * Certificates sit under their own root: the expiry banner does not become
 * stale because a price changed, and refetching it on every stock save would
 * be a second request for an answer that did not move.
 */
export const vendorCatalogKeys = {
  all: ['vendor-products'] as const,
  list: (query: VendorProductQuery) => [...vendorCatalogKeys.all, query] as const,
  detail: (id: string) => [...vendorCatalogKeys.all, 'detail', id] as const,
  certifications: () => ['vendor-product-certifications'] as const,
} as const;
