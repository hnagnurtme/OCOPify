import type { paths } from '@repo/api-contract';

/**
 * Every path "Doanh số & Đối soát" talks to.
 *
 * `satisfies Record<string, keyof paths>` keeps a typo here a compile error
 * rather than a 404 at runtime, the same guard `features/vendor-ops` uses.
 *
 * `APPLICATION` is the onboarding record, not a finance endpoint: the payout
 * bank account was collected there and lives on `vendor_applications`, a table
 * the `vendor` access mode cannot read. The widget therefore reads the
 * applicant's own copy (`plan/08` §4.2, `plan/HANDOFF.md` §1).
 */
export const VENDOR_FINANCE_ENDPOINTS = {
  SUMMARY: '/api/v1/vendor/finance/summary',
  REVENUE_SERIES: '/api/v1/vendor/finance/revenue-series',
  ADMIN_SUMMARY: '/api/v1/admin/vendors/{vendorId}/finance/summary',
  ADMIN_REVENUE_SERIES: '/api/v1/admin/vendors/{vendorId}/finance/revenue-series',
  PAYOUTS: '/api/v1/vendor/finance/payouts',
  LEDGER: '/api/v1/vendor/finance/ledger',

  APPLICATION: '/api/v1/vendor-applications/me',
} as const satisfies Record<string, keyof paths>;

/**
 * The statement of a payout row is the sub-order itself, so the link is built
 * as a string rather than imported from `features/vendor-orders` — plan/08 §5
 * forbids this feature from depending on that one.
 */
export function vendorOrderPath(subOrderCode: string): string {
  return `/vendor/orders/${encodeURIComponent(subOrderCode)}`;
}
