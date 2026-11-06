import type { components } from '@repo/api-contract';

import type {
  EscrowRow,
  FinanceActivity,
  FinanceRefundRow,
  FinanceSummary,
  VendorRef,
} from './types';

/*
 * `openapi-typescript` turns a nullable value into `T | unknown`. Those fields
 * are checked here, once, with a runtime guard rather than a cast (rule 12 §I.3).
 */

type Schemas = components['schemas'];
type RawSummary = Schemas['FinanceSummaryResponseDto']['data'];
type RawActivity = RawSummary['recentActivity'][number];
type RawEscrowRow = Schemas['EscrowPageResponseDto']['data'][number];
type RawRefundRow = Schemas['FinanceRefundPageResponseDto']['data'][number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function toNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toHoldSource(value: unknown): 'FINANCE' | 'OTHER' | null {
  return value === 'FINANCE' || value === 'OTHER' ? value : null;
}

function toVendor(value: unknown): VendorRef | null {
  if (!isRecord(value)) return null;
  const { id, name } = value;
  return typeof id === 'string' && typeof name === 'string' ? { id, name } : null;
}

function toActivity(raw: RawActivity): FinanceActivity {
  return { ...raw, subOrderCode: toText(raw.subOrderCode), vendor: toVendor(raw.vendor) };
}

export function toFinanceSummary(raw: RawSummary): FinanceSummary {
  return { ...raw, recentActivity: raw.recentActivity.map(toActivity) };
}

export function toEscrowRow(raw: RawEscrowRow): EscrowRow {
  return {
    ...raw,
    deliveredAt: toText(raw.deliveredAt),
    escrowReleaseAt: toText(raw.escrowReleaseAt),
    holdSource: toHoldSource(raw.holdSource),
    holdReason: toText(raw.holdReason),
  };
}

export function toFinanceRefundRow(raw: RawRefundRow): FinanceRefundRow {
  return {
    ...raw,
    subOrderCode: toText(raw.subOrderCode),
    vendor: toVendor(raw.vendor),
    notes: toText(raw.notes),
    processedAt: toText(raw.processedAt),
    prorataBasisMinor: toNumber(raw.prorataBasisMinor),
    vendorBorneMinor: toNumber(raw.vendorBorneMinor),
    platformBorneMinor: toNumber(raw.platformBorneMinor),
    commissionRateBps: toNumber(raw.commissionRateBps),
    subOrderPayableMinor: toNumber(raw.subOrderPayableMinor),
  };
}
