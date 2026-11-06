import type { components } from '@repo/api-contract';

import type { VendorRef } from './types';

/*
 * Pha 4 shapes of the finance desk (DR-0045 §5–§8): payout batches, RTO
 * charges, shipping adjustments and tax. Each starts at the generated
 * contract; the fields the generator widens to `unknown` (nullable ones) are
 * narrowed here, once, with runtime guards (rule 12 §I.3).
 */

type Schemas = components['schemas'];

type RawBatch = Schemas['PayoutBatchPageResponseDto']['data'][number];
type RawDetail = Schemas['PayoutBatchDetailResponseDto']['data'];
type RawItem = RawDetail['items'][number];
type RawStatement = Schemas['PayoutStatementResponseDto']['data'];
type RawRto = Schemas['RtoChargePageResponseDto']['data'][number];
type RawAdjustment = Schemas['ShippingAdjustmentPageResponseDto']['data'][number];
type RawTaxRow = Schemas['TaxReportPageResponseDto']['data'][number];
type RawTaxIssue = Schemas['TaxIssuePageResponseDto']['data'][number];
type RawTaxDetail = Schemas['TaxVendorDetailResponseDto']['data'];

export type FinanceFile = Schemas['FinanceFileResponseDto']['data'];
export type TaxReport = Schemas['TaxReportSummaryResponseDto']['data'];
export type TaxValidationRun = Schemas['TaxValidationRunResponseDto']['data'];

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function oneOf<T extends string>(value: unknown, options: readonly T[]): T | null {
  return options.find((option) => option === value) ?? null;
}

/* ------------------------------------------------------------------ payouts */

export type PayoutBatchStatus = RawBatch['status'];
export type PayoutItemStatus = RawItem['status'];

export const PAYOUT_BATCH_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'PAID',
  'CANCELLED',
] as const satisfies readonly PayoutBatchStatus[];

export type PayoutBatch = Omit<RawBatch, 'lockedAt' | 'approvedAt' | 'paidAt' | 'note'> & {
  lockedAt: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  note: string | null;
};

export interface PayoutItem {
  id: string;
  vendor: VendorRef;
  status: PayoutItemStatus;
  orderCount: number;
  grossAmountMinor: number;
  commissionAmountMinor: number;
  deductionAmountMinor: number;
  netAmountMinor: number;
  beneficiary: {
    bankCode: string | null;
    bankName: string | null;
    accountNumberMasked: string | null;
    accountHolder: string | null;
    isComplete: boolean;
  };
  paymentOrderCode: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  note: string | null;
}

export interface PayoutBatchDetail {
  batch: PayoutBatch;
  items: PayoutItem[];
}

export interface PayoutStatementLine {
  subOrderId: string;
  subOrderCode: string;
  orderCode: string;
  deliveredAt: string | null;
  subOrderValueMinor: number;
  commissionRateBps: number;
  commissionAmountMinor: number;
  netAmountMinor: number;
}

export interface PayoutStatement {
  batch: PayoutBatch;
  item: PayoutItem;
  lines: PayoutStatementLine[];
}

export function toPayoutBatch(raw: RawBatch): PayoutBatch {
  return {
    ...raw,
    lockedAt: text(raw.lockedAt),
    approvedAt: text(raw.approvedAt),
    paidAt: text(raw.paidAt),
    note: text(raw.note),
  };
}

export function toPayoutItem(raw: RawItem): PayoutItem {
  return {
    ...raw,
    beneficiary: {
      bankCode: text(raw.beneficiary.bankCode),
      bankName: text(raw.beneficiary.bankName),
      accountNumberMasked: text(raw.beneficiary.accountNumberMasked),
      accountHolder: text(raw.beneficiary.accountHolder),
      isComplete: raw.beneficiary.isComplete,
    },
    paymentOrderCode: text(raw.paymentOrderCode),
    approvedAt: text(raw.approvedAt),
    paidAt: text(raw.paidAt),
    note: text(raw.note),
  };
}

export function toPayoutDetail(raw: RawDetail): PayoutBatchDetail {
  return { batch: toPayoutBatch(raw.batch), items: raw.items.map(toPayoutItem) };
}

export function toPayoutStatement(raw: RawStatement): PayoutStatement {
  return {
    batch: toPayoutBatch(raw.batch),
    item: toPayoutItem(raw.item),
    lines: raw.lines.map((line) => ({ ...line, deliveredAt: text(line.deliveredAt) })),
  };
}

/* ------------------------------------------------------- RTO and shipping */

export const RTO_ASSESSMENTS = ['PENDING', 'CUSTOMER_FAULT', 'CARRIER_FAULT', 'CLOSED'] as const;
export type RtoAssessment = (typeof RTO_ASSESSMENTS)[number];

export type RtoCharge = Omit<RawRto, 'assessmentStatus' | 'debtRecordedAt' | 'debtAmountMinor'> & {
  assessmentStatus: RtoAssessment | null;
  debtRecordedAt: string | null;
  debtAmountMinor: number | null;
};

export function toRtoCharge(raw: RawRto): RtoCharge {
  return {
    ...raw,
    assessmentStatus: oneOf(raw.assessmentStatus, RTO_ASSESSMENTS),
    debtRecordedAt: text(raw.debtRecordedAt),
    debtAmountMinor: num(raw.debtAmountMinor),
  };
}

export type ShippingAdjustmentStatus = RawAdjustment['status'];

export const SHIPPING_ADJUSTMENT_STATUSES = [
  'PENDING',
  'DEDUCTED',
  'DISPUTED',
  'WAIVED',
] as const satisfies readonly ShippingAdjustmentStatus[];

export interface ParcelMeasure {
  weightGrams: number;
  lengthMm: number | null;
  widthMm: number | null;
  heightMm: number | null;
  feeMinor: number;
}

export type ShippingAdjustment = Omit<
  RawAdjustment,
  'declared' | 'actual' | 'disputeNote' | 'resolvedAt'
> & {
  declared: ParcelMeasure;
  actual: ParcelMeasure;
  disputeNote: string | null;
  resolvedAt: string | null;
};

function toMeasure(raw: RawAdjustment['declared']): ParcelMeasure {
  return {
    weightGrams: raw.weightGrams,
    lengthMm: num(raw.lengthMm),
    widthMm: num(raw.widthMm),
    heightMm: num(raw.heightMm),
    feeMinor: raw.feeMinor,
  };
}

export function toShippingAdjustment(raw: RawAdjustment): ShippingAdjustment {
  return {
    ...raw,
    declared: toMeasure(raw.declared),
    actual: toMeasure(raw.actual),
    disputeNote: text(raw.disputeNote),
    resolvedAt: text(raw.resolvedAt),
  };
}

/* ---------------------------------------------------------------------- tax */

export type TaxReportRow = Omit<RawTaxRow, 'entityType' | 'taxId' | 'address'> & {
  entityType: string | null;
  taxId: string | null;
  address: string | null;
};

export type TaxIssueStatus = RawTaxIssue['status'];
export type TaxIssueField = RawTaxIssue['field'];

export const TAX_ISSUE_STATUSES = [
  'OPEN',
  'RESOLVED',
  'IGNORED',
] as const satisfies readonly TaxIssueStatus[];

export const TAX_ISSUE_FIELDS = [
  'TAX_ID',
  'CCCD',
  'BANK_ACCOUNT',
  'ADDRESS',
] as const satisfies readonly TaxIssueField[];

export type TaxIssue = Omit<RawTaxIssue, 'detail' | 'resolutionNote' | 'resolvedAt'> & {
  detail: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
};

export interface TaxAuditEntry {
  id: string;
  action: string;
  actorEmail: string | null;
  note: string | null;
  createdAt: string;
}

export interface TaxVendorDetail {
  quarter: string;
  report: TaxReportRow;
  profile: {
    legalRepresentativeName: string | null;
    cccdMasked: string | null;
    bankName: string | null;
    bankAccountMasked: string | null;
    bankAccountHolder: string | null;
  };
  issues: TaxIssue[];
  log: TaxAuditEntry[];
}

export function toTaxReportRow(raw: RawTaxRow): TaxReportRow {
  return {
    ...raw,
    entityType: text(raw.entityType),
    taxId: text(raw.taxId),
    address: text(raw.address),
  };
}

export function toTaxIssue(raw: RawTaxIssue): TaxIssue {
  return {
    ...raw,
    detail: text(raw.detail),
    resolutionNote: text(raw.resolutionNote),
    resolvedAt: text(raw.resolvedAt),
  };
}

export function toTaxVendorDetail(raw: RawTaxDetail): TaxVendorDetail {
  return {
    quarter: raw.quarter,
    report: toTaxReportRow(raw.report),
    profile: {
      legalRepresentativeName: text(raw.profile.legalRepresentativeName),
      cccdMasked: text(raw.profile.cccdMasked),
      bankName: text(raw.profile.bankName),
      bankAccountMasked: text(raw.profile.bankAccountMasked),
      bankAccountHolder: text(raw.profile.bankAccountHolder),
    },
    issues: raw.issues.map(toTaxIssue),
    log: raw.log.map((entry) => {
      const after: unknown = entry.afterState;
      const note =
        typeof after === 'object' && after !== null && 'note' in after ? text(after.note) : null;
      return {
        id: entry.id,
        action: entry.action,
        actorEmail: text(entry.actorEmail),
        note,
        createdAt: entry.createdAt,
      };
    }),
  };
}

/* ------------------------------------------------------------------ quarter */

/** `2026-Q4` for the quarter holding `now` in Vietnam time. */
export function quarterOf(now: Date): string {
  const local = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return `${String(local.getUTCFullYear())}-Q${String(Math.floor(local.getUTCMonth() / 3) + 1)}`;
}

/** The current quarter and the `count − 1` before it, newest first. */
export function recentQuarters(now: Date, count: number): string[] {
  const [yearText, quarterText] = quarterOf(now).split('-Q');
  let year = Number(yearText);
  let quarter = Number(quarterText);
  const out: string[] = [];
  for (let index = 0; index < count; index += 1) {
    out.push(`${String(year)}-Q${String(quarter)}`);
    quarter -= 1;
    if (quarter === 0) {
      quarter = 4;
      year -= 1;
    }
  }
  return out;
}

export function isQuarter(value: string | null): value is string {
  return value !== null && /^\d{4}-Q[1-4]$/.test(value);
}
