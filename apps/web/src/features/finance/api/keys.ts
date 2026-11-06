import type { EscrowQuery, FinancePeriodRange, RefundQuery } from '@/features/finance/types';

/** Query keys as factories (rule 04 §D3). */
export const financeKeys = {
  all: ['finance'] as const,
  summary: (range: FinancePeriodRange) => [...financeKeys.all, 'summary', range] as const,
  escrowFlow: (days: number) => [...financeKeys.all, 'escrow-flow', days] as const,
  escrow: (query: EscrowQuery) => [...financeKeys.all, 'escrow', query] as const,
  refunds: (query: RefundQuery) => [...financeKeys.all, 'refunds', query] as const,
} as const;
