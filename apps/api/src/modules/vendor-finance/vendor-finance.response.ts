import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { REVENUE_SERIES_GRANULARITIES, VENDOR_LEDGER_ENTRY_TYPES } from './dto/index.js';

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

const PeriodSchema = z.object({
  from: z.string(),
  to: z.string(),
});

/**
 * The payout rule, carried as data rather than as a sentence.
 *
 * Figma `200:14224` writes a period code — "Kỳ 1 tháng 02/2026" — and nothing
 * in the database can produce one. What actually governs a payout is the four
 * gates of `EscrowSchedulerService`, so the screen states those instead
 * (`plan/08-vendor-orders-finance-dashboard.md` §3.2).
 */
const PayoutPolicySchema = z.object({
  /** `ESCROW_HOLD_DURATION_MS` of `escrow-scheduler.service.ts`, in hours. */
  holdHours: z.number().int(),
  /** COD orders also wait for the carrier reconciliation to reach SETTLED. */
  requiresCodReconciliation: z.boolean(),
  /** A disputed sub-order freezes its escrow and is skipped until resolved. */
  pausedByDispute: z.boolean(),
});

export const VendorFinanceSummarySchema = z.object({
  currencyCode: z.string(),
  period: PeriodSchema,
  /** The closing balance of the last ledger entry. */
  availableBalanceMinor: z.number().int(),
  /** Earned on delivered work that escrow has not released yet. */
  heldEarningsMinor: z.number().int(),
  /** What shoppers paid for this shop's sub-orders inside the period. */
  periodRevenueMinor: z.number().int(),
  /** The platform's share of that revenue, already computed on `sub_orders`. */
  periodCommissionMinor: z.number().int(),
  periodNetEarningMinor: z.number().int(),
  periodSubOrderCount: z.number().int(),
  /** Ledger `PAYOUT` entries inside the period. */
  periodPaidOutMinor: z.number().int(),
  payoutPolicy: PayoutPolicySchema,
});

export const VendorRevenuePointSchema = z.object({
  bucket: z.string(),
  revenueMinor: z.number().int(),
  commissionMinor: z.number().int(),
  netEarningMinor: z.number().int(),
  subOrderCount: z.number().int(),
});

export const VendorRevenueSeriesSchema = z.object({
  currencyCode: z.string(),
  period: PeriodSchema,
  granularity: z.enum(REVENUE_SERIES_GRANULARITIES),
  points: z.array(VendorRevenuePointSchema),
});

export const VendorPayoutSchema = z.object({
  id: z.string(),
  /** The ledger's own order; the table is sorted on it, never on a date. */
  sequenceNo: z.number().int(),
  subOrderId: z.union([z.string(), z.null()]),
  /** Also the link target: `/vendor/orders/<subOrderCode>` is the statement. */
  subOrderCode: z.union([z.string(), z.null()]),
  amountMinor: z.number().int(),
  balanceAfterMinor: z.number().int(),
  bankTransferRef: z.union([z.string(), z.null()]),
  description: z.string(),
  settledAt: z.string(),
});

export const VendorLedgerEntrySchema = z.object({
  id: z.string(),
  sequenceNo: z.number().int(),
  entryType: z.enum(VENDOR_LEDGER_ENTRY_TYPES),
  direction: z.enum(['CREDIT', 'DEBIT']),
  amountMinor: z.number().int(),
  balanceBeforeMinor: z.number().int(),
  balanceAfterMinor: z.number().int(),
  subOrderCode: z.union([z.string(), z.null()]),
  description: z.string(),
  createdAt: z.string(),
});

const PayoutPageMetaSchema = PageMetaSchema.extend({
  /** The sum over the whole filtered set, not over the visible page. */
  totalAmountMinor: z.number().int(),
});

export class VendorFinanceSummaryResponseDto extends createZodDto(
  z.object({ data: VendorFinanceSummarySchema }),
) {}

export class VendorRevenueSeriesResponseDto extends createZodDto(
  z.object({ data: VendorRevenueSeriesSchema }),
) {}

export class VendorPayoutPageResponseDto extends createZodDto(
  z.object({ data: z.array(VendorPayoutSchema), meta: PayoutPageMetaSchema }),
) {}

export class VendorLedgerPageResponseDto extends createZodDto(
  z.object({ data: z.array(VendorLedgerEntrySchema), meta: PageMetaSchema }),
) {}
