import type { components, operations } from '@repo/api-contract';

/*
 * Every shape starts at the generated contract. `openapi-typescript` renders a
 * nullable column as `T | unknown`, which collapses to `unknown`, so the
 * nullable fields are restated as `T | null` and narrowed once in
 * `normalize.ts` rather than cast at every read site.
 */

export type RawPlatformVoucher = components['schemas']['PlatformVoucherResponseDto']['data'];
type RawListMeta = components['schemas']['PlatformVoucherPageResponseDto']['meta'];
export type RawPlatformVoucherStats =
  components['schemas']['PlatformVoucherStatsResponseDto']['data'];

export type PlatformVoucherState = RawPlatformVoucher['state'];
export type VoucherDiscountType = RawPlatformVoucher['discountType'];

export const PLATFORM_VOUCHER_STATES = [
  'RUNNING',
  'SCHEDULED',
  'PAUSED',
  'EXPIRED',
] as const satisfies readonly PlatformVoucherState[];

export function isPlatformVoucherState(value: string): value is PlatformVoucherState {
  return PLATFORM_VOUCHER_STATES.some((candidate) => candidate === value);
}

export interface PlatformVoucher extends Omit<
  RawPlatformVoucher,
  'description' | 'maxDiscountMinor' | 'usageLimit'
> {
  description: string | null;
  maxDiscountMinor: number | null;
  usageLimit: number | null;
}

export interface PlatformVoucherList {
  items: PlatformVoucher[];
  meta: RawListMeta;
}

export interface PlatformVoucherStats extends Omit<RawPlatformVoucherStats, 'budget'> {
  budget: { allocatedMinor: number | null; spentMinor: number };
}

/** The query the list endpoint accepts, straight from the contract. */
export type PlatformVoucherListParams = NonNullable<
  operations['AdminPlatformVouchersController_list_v1']['parameters']['query']
>;

export interface PlatformVoucherQuery {
  page: number;
  limit: number;
  state?: PlatformVoucherState | undefined;
}

export type CreatePlatformVoucherBody = components['schemas']['CreatePlatformVoucherDto'];
export type UpsertPlatformVoucherBudgetBody =
  components['schemas']['UpsertPlatformVoucherBudgetDto'];
export type PlatformVoucherBudget =
  components['schemas']['PlatformVoucherBudgetResponseDto']['data'];
export type UpdatePlatformVoucherBody = components['schemas']['UpdatePlatformVoucherDto'];

/**
 * What the badge says. The API has four derived states and folds an exhausted
 * voucher into `EXPIRED`; Figma draws "Hết lượt" as its own state, so the fifth
 * one is told apart here from `usedCount >= usageLimit` (DR-0042 Lệch #25).
 */
export type VoucherDisplayStatus = PlatformVoucherState | 'EXHAUSTED';

export function displayStatus(voucher: PlatformVoucher): VoucherDisplayStatus {
  if (
    voucher.state === 'EXPIRED' &&
    voucher.usageLimit !== null &&
    voucher.usedCount >= voucher.usageLimit
  ) {
    return 'EXHAUSTED';
  }
  return voucher.state;
}

/** Whether the server froze this field after the first redemption. */
export function isFieldLocked(voucher: PlatformVoucher | undefined, field: string): boolean {
  return voucher?.lockedFields.includes(field) ?? false;
}
