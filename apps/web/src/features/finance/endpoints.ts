import type { paths } from '@repo/api-contract';

/**
 * The four read-only paths of the finance desk (DR-0045 §2).
 * `satisfies Record<string, keyof paths>` keeps a typo a compile error.
 */
export const FINANCE_ENDPOINTS = {
  SUMMARY: '/api/v1/finance/summary',
  ESCROW_FLOW: '/api/v1/finance/escrow-flow',
  ESCROW: '/api/v1/finance/escrow',
  REFUNDS: '/api/v1/finance/refunds',
} as const satisfies Record<string, keyof paths>;

/**
 * Where the overview's queue rows lead. Plain strings: features link through
 * paths, never through imports (plan/10 §4).
 */
export const FINANCE_LINKS = {
  OPEN_REFUNDS: '/finance/refunds?status=PENDING',
  TAX: '/finance/tax',
  ESCROW: '/finance/escrow',
} as const;
