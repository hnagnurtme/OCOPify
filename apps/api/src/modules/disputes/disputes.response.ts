import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { DISPUTE_REASONS } from './disputes.constants.js';

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

/** A number now and the same number at the start of today (Vietnam time). */
const DayOverDaySchema = z.object({
  current: z.number().int(),
  /**
   * Approximate: there is no state history, so "yesterday" is rebuilt from
   * `created_at` / `processed_at` / `updated_at` (DR-0046 §2, TODO(plan10-3f)).
   */
  yesterday: z.number().int(),
});

export const DisputeSummarySchema = z.object({
  currencyCode: z.string(),
  /** The instant the numbers were read. */
  asOf: z.string(),
  /** The start of today in `Asia/Ho_Chi_Minh`, where `yesterday` is measured. */
  dayStartedAt: z.string(),
  /** Inclusive small-claim ceiling of Q51, in minor units. */
  smallClaimThresholdMinor: z.number().int(),
  /** "Khiếu nại chờ xử lý": open refunds of the two dispute reasons. */
  openCases: DayOverDaySchema,
  /** "Ký quỹ đang Đóng băng": sub-orders whose escrow is `FROZEN`. */
  frozenEscrow: z.object({
    amountMinor: z.number().int(),
    subOrderCount: z.number().int(),
  }),
  /** "Đơn RTO chờ thẩm định": shipments in `RETURNING` or `RETURNED`. */
  pendingRto: DayOverDaySchema,
  /** Open cases at or under the small-claim ceiling. */
  smallClaimsOpen: z.number().int(),
});

export const DisputeEvidenceSchema = z.object({
  type: z.enum(['IMAGE', 'VIDEO']),
  url: z.string(),
});

export const DisputeCaseSchema = z.object({
  /** The refund id: a case is one `refunds` row until `disputes` exists. */
  id: z.string(),
  refundCode: z.string(),
  reason: z.enum(DISPUTE_REASONS),
  status: z.enum(['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED']),
  amountMinor: z.number().int(),
  currencyCode: z.string(),
  /** Chosen by the customer when filing; decides which approve button applies. */
  isReturnRequired: z.boolean(),
  refundDestinationType: z.enum(['ORIGINAL_PAYMENT', 'BANK_ACCOUNT', 'PLATFORM_VOUCHER']),
  /** What the customer wrote, or the officer's note once decided. */
  customerNote: z.string().nullable(),
  createdAt: z.string(),
  processedAt: z.string().nullable(),
  /** `amountMinor` at or under `SMALL_CLAIM_THRESHOLD_MINOR`. */
  isSmallClaim: z.boolean(),
  subOrder: z
    .object({
      id: z.string(),
      code: z.string(),
      status: z.string(),
      escrowStatus: z.string(),
    })
    .nullable(),
  orderCode: z.string(),
  customer: z.object({ id: z.string(), fullName: z.string() }),
  vendor: z.object({ id: z.string(), name: z.string() }).nullable(),
  /**
   * Media from support tickets whose `order_ref` names this sub-order or its
   * order. Empty when none matches (`evidenceImages` is not stored,
   * TODO(plan10-3f)).
   */
  evidence: z.array(DisputeEvidenceSchema),
});

export class DisputeSummaryResponseDto extends createZodDto(
  z.object({ data: DisputeSummarySchema }),
) {}

export class DisputeCasePageResponseDto extends createZodDto(
  z.object({ data: z.array(DisputeCaseSchema), meta: PageMetaSchema }),
) {}

export class DisputeCaseResponseDto extends createZodDto(z.object({ data: DisputeCaseSchema })) {}

export type DisputeSummary = z.infer<typeof DisputeSummarySchema>;
export type DisputeCase = z.infer<typeof DisputeCaseSchema>;
export type DisputeEvidence = z.infer<typeof DisputeEvidenceSchema>;
