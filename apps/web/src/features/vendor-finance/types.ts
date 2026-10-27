import type { components } from '@repo/api-contract';

/*
 * Every shape starts at the generated contract. The one thing restated is
 * nullability: `openapi-typescript` renders a nullable column as
 * `T | unknown`, which collapses to `unknown`, so those keys are re-declared
 * with `Omit` — the same approach `features/vendor-ops/types.ts` takes, and
 * the reason no `as` appears in this feature.
 */

export type VendorFinanceSummary = components['schemas']['VendorFinanceSummaryResponseDto']['data'];

export type VendorRevenueSeries = components['schemas']['VendorRevenueSeriesResponseDto']['data'];

export type VendorRevenuePoint = VendorRevenueSeries['points'][number];

export type RevenueGranularity = VendorRevenueSeries['granularity'];

export const REVENUE_GRANULARITIES = [
  'day',
  'week',
  'month',
] as const satisfies readonly RevenueGranularity[];

type RawPayout = components['schemas']['VendorPayoutPageResponseDto']['data'][number];

export interface VendorPayout extends Omit<
  RawPayout,
  'subOrderId' | 'subOrderCode' | 'bankTransferRef'
> {
  subOrderId: string | null;
  subOrderCode: string | null;
  bankTransferRef: string | null;
}

export type VendorPayoutMeta = components['schemas']['VendorPayoutPageResponseDto']['meta'];

export interface VendorPayoutPage {
  items: VendorPayout[];
  meta: VendorPayoutMeta;
}

/** The payout bank account the cooperative gave during onboarding. */
export interface VendorBankAccount {
  bankCode: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountHolder: string | null;
}

export interface FinancePeriod {
  from: string;
  to: string;
}

export interface PayoutQuery extends Partial<FinancePeriod> {
  page: number;
  limit: number;
}
