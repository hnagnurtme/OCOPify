import type {
  FinancePeriod,
  PayoutQuery,
  RevenueGranularity,
} from '@/features/vendor-finance/types';

/**
 * Query keys as factories (rule 04 §D3), one root per block of the screen.
 *
 * Separate roots on purpose: changing the chart's granularity must not refetch
 * the payout table, which is the slow query of the three.
 */
export const vendorFinanceKeys = {
  summary: ['vendor-finance-summary'] as const,
  summaryFor: (period: Partial<FinancePeriod>, vendorId?: string) =>
    [...vendorFinanceKeys.summary, vendorId ?? 'self', period] as const,

  revenue: ['vendor-finance-revenue'] as const,
  revenueFor: (
    period: Partial<FinancePeriod>,
    granularity: RevenueGranularity,
    vendorId?: string,
  ) => [...vendorFinanceKeys.revenue, vendorId ?? 'self', granularity, period] as const,

  payouts: ['vendor-finance-payouts'] as const,
  payoutList: (query: PayoutQuery) => [...vendorFinanceKeys.payouts, query] as const,

  bankAccount: ['vendor-finance-bank-account'] as const,
} as const;
