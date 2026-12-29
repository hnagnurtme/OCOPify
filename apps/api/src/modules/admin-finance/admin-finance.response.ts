import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  ESCROW_ACTIVITY_TYPES,
  ESCROW_STATUSES,
  PAYOUT_STATUSES,
  REFUND_DESTINATION_TYPES,
  REFUND_REASONS,
  REFUND_SCOPES,
  REFUND_STATUSES,
  REFUND_WAITING_STEPS,
  SUB_ORDER_STATUSES,
} from './admin-finance.constants.js';

/*
 * Response shapes of the finance desk (DR-0045 §2). Money is `*Minor`
 * (integer đồng): no float crosses the contract.
 */

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

const PeriodSchema = z.object({ from: z.string(), to: z.string() });

const VendorRefSchema = z.object({ id: z.string(), name: z.string() });

/* ------------------------------------------------------------------ summary */

/** The two figures of a period that have a "so với kỳ trước" chip. */
export const FinancePeriodTotalsSchema = z.object({
  /** `CREDIT` into `PLATFORM_ESCROW` in the period: money that reached the platform. */
  transactionVolumeMinor: z.number().int(),
  /** `CREDIT − DEBIT` of `PLATFORM_REVENUE` in the period. */
  serviceRevenueMinor: z.number().int(),
});

export const FinanceEscrowBalanceSchema = z.object({
  /** `payable_minor` of sub-orders whose money is held (`HOLDING` or `FROZEN`). */
  heldMinor: z.number().int(),
  heldCount: z.number().int(),
  /** The `FROZEN` part of the above. */
  frozenMinor: z.number().int(),
  frozenCount: z.number().int(),
});

export const FinancePayoutForecastSchema = z.object({
  /** The shops' net of every sub-order a payout batch could draw now (`payableConditions`). */
  amountMinor: z.number().int(),
  subOrderCount: z.number().int(),
  /** Distinct shops that would receive a payout ("Đối tác nhận"). */
  vendorCount: z.number().int(),
});

export const FinanceQueueSchema = z.object({
  /** Refunds still `PENDING` or `PROCESSING`. */
  openRefundCount: z.number().int(),
  /** Active shops without a `tax_id`. */
  vendorsMissingTaxIdCount: z.number().int(),
});

export const FinanceActivitySchema = z.object({
  id: z.string(),
  entryType: z.enum(ESCROW_ACTIVITY_TYPES),
  direction: z.enum(['CREDIT', 'DEBIT']),
  amountMinor: z.number().int(),
  occurredAt: z.string(),
  subOrderCode: z.union([z.string(), z.null()]),
  vendor: z.union([VendorRefSchema, z.null()]),
});

export const FinanceSummarySchema = z.object({
  currencyCode: z.string(),
  period: PeriodSchema,
  /** Same length as `period`, ending where it starts. */
  previousPeriod: PeriodSchema,
  current: FinancePeriodTotalsSchema,
  previous: FinancePeriodTotalsSchema,
  /** "Now", not "in the period": a balance has no window. */
  escrow: FinanceEscrowBalanceSchema,
  payoutForecast: FinancePayoutForecastSchema,
  queue: FinanceQueueSchema,
  /** The latest `PLATFORM_ESCROW` ledger entries, newest first. */
  recentActivity: z.array(FinanceActivitySchema),
});

/* -------------------------------------------------------------- escrow flow */

export const EscrowFlowPointSchema = z.object({
  /** Calendar day in `Asia/Ho_Chi_Minh`, `YYYY-MM-DD`. */
  day: z.string(),
  /** `CREDIT` into `PLATFORM_ESCROW` ("Tiền vào Ký quỹ"). */
  inflowMinor: z.number().int(),
  /** `ESCROW_RELEASE_TO_VENDOR` out of `PLATFORM_ESCROW` ("Tiền Mở khóa/Giải ngân"). */
  releasedMinor: z.number().int(),
});

export const EscrowFlowSchema = z.object({
  currencyCode: z.string(),
  timeZone: z.string(),
  days: z.number().int(),
  /** Dense: one point per day, oldest first, today last. */
  points: z.array(EscrowFlowPointSchema),
});

/* -------------------------------------------------------------- escrow list */

export const EscrowRowSchema = z.object({
  subOrderId: z.string(),
  subOrderCode: z.string(),
  orderCode: z.string(),
  vendor: VendorRefSchema,
  payableMinor: z.number().int(),
  status: z.enum(SUB_ORDER_STATUSES),
  escrowStatus: z.enum(ESCROW_STATUSES),
  payoutStatus: z.enum(PAYOUT_STATUSES),
  /** Proof of delivery instant; `null` until the carrier delivers. */
  deliveredAt: z.union([z.string(), z.null()]),
  /** When the hold ends and the payout may run; `null` before delivery. */
  escrowReleaseAt: z.union([z.string(), z.null()]),
  /**
   * Who froze a `FROZEN` escrow (Q50): `FINANCE` when the latest freeze/unfreeze
   * audit of the desk is a freeze — only then may the desk lift it; `OTHER` is a
   * dispute or refund. `null` when not frozen.
   */
  holdSource: z.union([z.enum(['FINANCE', 'OTHER']), z.null()]),
  /** The desk's freeze reason, when `holdSource` is `FINANCE`. */
  holdReason: z.union([z.string(), z.null()]),
});

/* ------------------------------------------------------------------ refunds */

export const FinanceRefundRowSchema = z.object({
  id: z.string(),
  refundCode: z.string(),
  orderCode: z.string(),
  subOrderCode: z.union([z.string(), z.null()]),
  vendor: z.union([VendorRefSchema, z.null()]),
  amountMinor: z.number().int(),
  reason: z.enum(REFUND_REASONS),
  status: z.enum(REFUND_STATUSES),
  /** The step an open refund waits for; `null` once settled, or when none is known. */
  waitingOn: z.enum(REFUND_WAITING_STEPS).nullable(),
  isReturnRequired: z.boolean(),
  destinationType: z.enum(REFUND_DESTINATION_TYPES),
  notes: z.union([z.string(), z.null()]),
  createdAt: z.string(),
  processedAt: z.union([z.string(), z.null()]),
  /** "Phân loại" (step 4d): toàn phần / bán phần. */
  refundScope: z.enum(REFUND_SCOPES),
  /** The pro-rata base: the sub-order's `payable_minor` when allocated. */
  prorataBasisMinor: z.union([z.number().int(), z.null()]),
  /** "Chi tiết phân bổ": the shop's and the platform's share; `null` until allocated. */
  vendorBorneMinor: z.union([z.number().int(), z.null()]),
  platformBorneMinor: z.union([z.number().int(), z.null()]),
  /** The sub-order's commission rate, for the allocation dialog (Q56). */
  commissionRateBps: z.union([z.number().int(), z.null()]),
  /** The sub-order's paid amount, the pro-rata base before allocation. */
  subOrderPayableMinor: z.union([z.number().int(), z.null()]),
});

/* ------------------------------------------------------------ response DTOs */

export class FinanceSummaryResponseDto extends createZodDto(
  z.object({ data: FinanceSummarySchema }),
) {}

export class EscrowFlowResponseDto extends createZodDto(z.object({ data: EscrowFlowSchema })) {}

export class EscrowPageResponseDto extends createZodDto(
  z.object({ data: z.array(EscrowRowSchema), meta: PageMetaSchema }),
) {}

export class EscrowRowResponseDto extends createZodDto(z.object({ data: EscrowRowSchema })) {}

export class FinanceRefundRowResponseDto extends createZodDto(
  z.object({ data: FinanceRefundRowSchema }),
) {}

export class FinanceRefundPageResponseDto extends createZodDto(
  z.object({ data: z.array(FinanceRefundRowSchema), meta: PageMetaSchema }),
) {}

export type FinancePeriodTotals = z.infer<typeof FinancePeriodTotalsSchema>;
export type FinanceEscrowBalance = z.infer<typeof FinanceEscrowBalanceSchema>;
export type FinancePayoutForecast = z.infer<typeof FinancePayoutForecastSchema>;
export type FinanceQueue = z.infer<typeof FinanceQueueSchema>;
export type FinanceActivity = z.infer<typeof FinanceActivitySchema>;
export type FinanceSummary = z.infer<typeof FinanceSummarySchema>;
export type EscrowFlowPoint = z.infer<typeof EscrowFlowPointSchema>;
export type EscrowFlow = z.infer<typeof EscrowFlowSchema>;
export type EscrowRow = z.infer<typeof EscrowRowSchema>;
export type FinanceRefundRow = z.infer<typeof FinanceRefundRowSchema>;
