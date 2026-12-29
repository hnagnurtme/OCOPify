import type { components } from '@repo/api-contract';

/*
 * Every shape starts at the generated contract (rule 04). The nullable fields
 * the generator widens to `unknown` are narrowed once, in `normalize.ts`.
 */

type Schemas = components['schemas'];

type RawSummary = Schemas['FinanceSummaryResponseDto']['data'];
type RawActivity = RawSummary['recentActivity'][number];
type RawEscrowRow = Schemas['EscrowPageResponseDto']['data'][number];
type RawRefundRow = Schemas['FinanceRefundPageResponseDto']['data'][number];

export interface VendorRef {
  id: string;
  name: string;
}

export type FinanceActivity = Omit<RawActivity, 'subOrderCode' | 'vendor'> & {
  subOrderCode: string | null;
  vendor: VendorRef | null;
};

export type FinanceSummary = Omit<RawSummary, 'recentActivity'> & {
  recentActivity: FinanceActivity[];
};

export type FinancePeriodTotals = FinanceSummary['current'];

export type EscrowFlow = Schemas['EscrowFlowResponseDto']['data'];
export type EscrowFlowPoint = EscrowFlow['points'][number];

export type EscrowRow = Omit<
  RawEscrowRow,
  'deliveredAt' | 'escrowReleaseAt' | 'holdSource' | 'holdReason'
> & {
  deliveredAt: string | null;
  escrowReleaseAt: string | null;
  /** Q50: `FINANCE` when the desk froze it and may lift it; `OTHER` is a dispute. */
  holdSource: 'FINANCE' | 'OTHER' | null;
  holdReason: string | null;
};

export type EscrowStatus = EscrowRow['escrowStatus'];
export type PayoutStatus = EscrowRow['payoutStatus'];

export type FinanceRefundRow = Omit<
  RawRefundRow,
  | 'subOrderCode'
  | 'vendor'
  | 'notes'
  | 'processedAt'
  | 'prorataBasisMinor'
  | 'vendorBorneMinor'
  | 'platformBorneMinor'
  | 'commissionRateBps'
  | 'subOrderPayableMinor'
> & {
  subOrderCode: string | null;
  vendor: VendorRef | null;
  notes: string | null;
  processedAt: string | null;
  prorataBasisMinor: number | null;
  vendorBorneMinor: number | null;
  platformBorneMinor: number | null;
  commissionRateBps: number | null;
  subOrderPayableMinor: number | null;
};

export type RefundScope = FinanceRefundRow['refundScope'];

export type RefundReason = FinanceRefundRow['reason'];
export type RefundStatus = FinanceRefundRow['status'];
export type RefundWaitingStep = NonNullable<FinanceRefundRow['waitingOn']>;

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface EscrowPage {
  items: EscrowRow[];
  meta: PageMeta;
}

export interface FinanceRefundPage {
  items: FinanceRefundRow[];
  meta: PageMeta;
}

export interface EscrowQuery {
  page: number;
  limit: number;
  q?: string;
  escrowStatus?: EscrowStatus;
}

export interface RefundQuery {
  page: number;
  limit: number;
  q?: string;
  reason?: RefundReason;
  status?: RefundStatus;
}

/** The half-open window `[from, to)` the API takes, as ISO instants. */
export interface FinancePeriodRange {
  from: string;
  to: string;
}

export const ESCROW_STATUSES = [
  'HOLDING',
  'FROZEN',
  'RELEASED',
  'REFUNDED',
] as const satisfies readonly EscrowStatus[];

export const REFUND_REASONS = [
  'USER_CANCEL',
  'VENDOR_REJECT',
  'SLA_TIMEOUT',
  'LATE_IPN_NO_STOCK',
  'DISPUTE_WON',
  'PERISHABLE_DAMAGED',
  'GOODS_RETURNED',
  'QUALITY_DISPUTE',
  'RTO_RETURNED',
] as const satisfies readonly RefundReason[];

export const REFUND_STATUSES = [
  'PENDING',
  'PROCESSING',
  'SUCCEEDED',
  'FAILED',
] as const satisfies readonly RefundStatus[];

export function toEscrowStatus(value: string | null): EscrowStatus | undefined {
  return ESCROW_STATUSES.find((candidate) => candidate === value);
}

export function toRefundReason(value: string | null): RefundReason | undefined {
  return REFUND_REASONS.find((candidate) => candidate === value);
}

export function toRefundStatus(value: string | null): RefundStatus | undefined {
  return REFUND_STATUSES.find((candidate) => candidate === value);
}
