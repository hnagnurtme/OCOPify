import type { paths } from '@repo/api-contract';

/**
 * The paths of the finance desk (DR-0045 §2, §5–§8).
 * `satisfies Record<string, keyof paths>` keeps a typo a compile error.
 */
export const FINANCE_ENDPOINTS = {
  SUMMARY: '/api/v1/finance/summary',
  ESCROW_FLOW: '/api/v1/finance/escrow-flow',
  ESCROW: '/api/v1/finance/escrow',
  REFUNDS: '/api/v1/finance/refunds',
  ESCROW_FREEZE: '/api/v1/finance/escrow/{subOrderId}/freeze',
  ESCROW_UNFREEZE: '/api/v1/finance/escrow/{subOrderId}/unfreeze',
  REFUND_ALLOCATION: '/api/v1/finance/refunds/{id}/allocation',
  RTO_CHARGES: '/api/v1/finance/rto-charges',
  RTO_DEBT: '/api/v1/finance/rto-charges/{shipmentId}/debt',
  SHIPPING_ADJUSTMENTS: '/api/v1/finance/shipping-adjustments',
  SHIPPING_DEDUCTION: '/api/v1/finance/shipping-adjustments/{id}/deduction',
  SHIPPING_DISPUTE: '/api/v1/finance/shipping-adjustments/{id}/dispute',
  SHIPPING_WAIVER: '/api/v1/finance/shipping-adjustments/{id}/waiver',
  PAYOUT_BATCHES: '/api/v1/finance/payout-batches',
  PAYOUT_BATCH: '/api/v1/finance/payout-batches/{id}',
  PAYOUT_LOCK: '/api/v1/finance/payout-batches/{id}/lock',
  PAYOUT_APPROVAL: '/api/v1/finance/payout-batches/{id}/approval',
  PAYOUT_CANCELLATION: '/api/v1/finance/payout-batches/{id}/cancellation',
  PAYOUT_EXPORT: '/api/v1/finance/payout-batches/{id}/export',
  PAYOUT_STATEMENT: '/api/v1/finance/payout-batches/{id}/items/{itemId}/statement',
  PAYOUT_STATEMENT_EXPORT: '/api/v1/finance/payout-batches/{id}/items/{itemId}/statement/export',
  RECONCILIATIONS: '/api/v1/logistics/reconciliations',
  RECONCILIATION_GENERATE: '/api/v1/logistics/reconciliations/generate',
  RECONCILIATION_SETTLE: '/api/v1/logistics/reconciliations/{id}/settle',
  TAX_REPORTS: '/api/v1/finance/tax-reports',
  TAX_SUMMARY: '/api/v1/finance/tax-reports/summary',
  TAX_VENDOR: '/api/v1/finance/tax-reports/vendors/{vendorId}',
  TAX_ISSUES: '/api/v1/finance/tax-validation-issues',
  TAX_VALIDATIONS: '/api/v1/finance/tax-validations',
  TAX_ISSUE_RESOLUTION: '/api/v1/finance/tax-validation-issues/{id}/resolution',
  TAX_EXPORTS: '/api/v1/finance/tax-exports',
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
