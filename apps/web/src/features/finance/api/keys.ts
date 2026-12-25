import type { EscrowQuery, FinancePeriodRange, RefundQuery } from '@/features/finance/types';

/** Query keys as factories (rule 04 §D3). */
export const financeKeys = {
  all: ['finance'] as const,
  summary: (range: FinancePeriodRange) => [...financeKeys.all, 'summary', range] as const,
  escrowFlow: (days: number) => [...financeKeys.all, 'escrow-flow', days] as const,
  escrow: (query: EscrowQuery) => [...financeKeys.all, 'escrow', query] as const,
  refunds: (query: RefundQuery) => [...financeKeys.all, 'refunds', query] as const,
  reconciliations: () => [...financeKeys.all, 'reconciliations'] as const,
  rto: (query: PageQuery & { recorded?: string }) => [...financeKeys.all, 'rto', query] as const,
  adjustments: (query: PageQuery & { status?: string }) =>
    [...financeKeys.all, 'shipping-adjustments', query] as const,
  payoutBatches: (query: PageQuery & { status?: string }) =>
    [...financeKeys.all, 'payout-batches', query] as const,
  payoutBatch: (id: string) => [...financeKeys.all, 'payout-batch', id] as const,
  payoutStatement: (id: string, itemId: string) =>
    [...financeKeys.all, 'payout-statement', id, itemId] as const,
  taxReport: (query: PageQuery & { quarter: string }) =>
    [...financeKeys.all, 'tax-report', query] as const,
  taxSummary: (quarter: string) => [...financeKeys.all, 'tax-summary', quarter] as const,
  taxVendor: (vendorId: string, quarter: string) =>
    [...financeKeys.all, 'tax-vendor', vendorId, quarter] as const,
  taxIssues: (query: PageQuery & { quarter: string; status?: string; field?: string }) =>
    [...financeKeys.all, 'tax-issues', query] as const,
} as const;

interface PageQuery {
  page: number;
  limit: number;
  q?: string;
}
