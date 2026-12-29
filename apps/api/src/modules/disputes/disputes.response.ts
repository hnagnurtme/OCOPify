import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  CARRIER_CALL_OUTCOMES,
  DISPUTE_EVIDENCE_KINDS,
  DISPUTE_REASON_CODES,
  DISPUTE_STATUSES,
  RTO_STATUSES,
} from './disputes.constants.js';

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

/** A number now and the same number at the start of today (Vietnam time). */
const DayOverDaySchema = z.object({
  current: z.number().int(),
  /** Rebuilt from `created_at` and `decided_at` / `assessed_at` (DR-0046 §6). */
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
  /** "Khiếu nại chờ xử lý": `disputes` in `PENDING`. */
  openCases: DayOverDaySchema,
  /** "Ký quỹ đang Đóng băng": sub-orders whose escrow is `FROZEN`. */
  frozenEscrow: z.object({
    amountMinor: z.number().int(),
    subOrderCount: z.number().int(),
  }),
  /** "Đơn RTO chờ thẩm định": `rto_assessments` in `PENDING`. */
  pendingRto: DayOverDaySchema,
  /** Open cases at or under the small-claim ceiling. */
  smallClaimsOpen: z.number().int(),
  /** Fast-track cases the Q51 job will refund, and the earliest `auto_resolve_at`. */
  autoResolve: z.object({
    pending: z.number().int(),
    nextAt: z.string().nullable(),
  }),
  /** Return waybills still waiting for pick-up 48 hours after the decision. */
  overdueRetrievals: z.number().int(),
});

export const DisputeEvidenceSchema = z.object({
  type: z.enum(['IMAGE', 'VIDEO']),
  url: z.string(),
  /** `dispute_evidence.kind`; `null` for media from a support ticket. */
  kind: z.enum(DISPUTE_EVIDENCE_KINDS).nullable(),
  /** `DISPUTE` (filed with the complaint) or `TICKET` (support ticket naming the order). */
  source: z.enum(['DISPUTE', 'TICKET']),
});

/** "Đánh giá hệ thống" (Figma `400:20148`), recomputed when read. */
export const DisputeAssessmentSchema = z.object({
  smallClaimThresholdMinor: z.number().int(),
  isSmallClaim: z.boolean(),
  /** Q52: fast refunds the customer used in the rolling window, this case excluded. */
  quotaUsed: z.number().int(),
  quotaLimit: z.number().int(),
  quotaWindowMonths: z.number().int(),
  isQuotaExceeded: z.boolean(),
  isNearExpiryException: z.boolean(),
  /** Stored at intake: the Q51 job refunds this case at `autoResolveAt`. */
  isFastTrack: z.boolean(),
  autoResolveAt: z.string().nullable(),
});

export const DisputeCaseSchema = z.object({
  /** The `disputes` id. */
  id: z.string(),
  disputeCode: z.string(),
  status: z.enum(DISPUTE_STATUSES),
  reasonCode: z.enum(DISPUTE_REASON_CODES),
  claimedAmountMinor: z.number().int(),
  approvedAmountMinor: z.number().int().nullable(),
  currencyCode: z.string(),
  /** The customer's choice when filing; the officer may still decide otherwise. */
  isReturnRequired: z.boolean(),
  refund: z
    .object({
      id: z.string(),
      code: z.string(),
      status: z.enum(['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED']),
      destinationType: z.enum(['ORIGINAL_PAYMENT', 'BANK_ACCOUNT', 'PLATFORM_VOUCHER']),
    })
    .nullable(),
  /** What the customer wrote. */
  customerNote: z.string().nullable(),
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
  decidedByActor: z.enum(['USER', 'SYSTEM_CRON']).nullable(),
  decisionNote: z.string().nullable(),
  assessment: DisputeAssessmentSchema,
  returnShipment: z
    .object({ id: z.string(), trackingCode: z.string(), shippingStatus: z.string() })
    .nullable(),
  subOrder: z.object({
    id: z.string(),
    code: z.string(),
    status: z.string(),
    escrowStatus: z.string(),
  }),
  orderCode: z.string(),
  customer: z.object({ id: z.string(), fullName: z.string() }),
  vendor: z.object({ id: z.string(), name: z.string() }),
  /** Evidence filed with the complaint, then media of support tickets naming the order. */
  evidence: z.array(DisputeEvidenceSchema),
});

export const CarrierCallSchema = z.object({
  id: z.string(),
  calledAt: z.string(),
  outcome: z.enum(CARRIER_CALL_OUTCOMES),
  durationSeconds: z.number().int(),
  note: z.string().nullable(),
  source: z.enum(['MOCK_CARRIER', 'CARRIER_API', 'MANUAL']),
});

export const RtoAssessmentSchema = z.object({
  id: z.string(),
  status: z.enum(RTO_STATUSES),
  shipment: z.object({
    id: z.string(),
    trackingCode: z.string(),
    carrierCode: z.string(),
    shippingStatus: z.string(),
  }),
  subOrder: z.object({ id: z.string(), code: z.string() }),
  orderCode: z.string(),
  vendor: z.object({ id: z.string(), name: z.string() }),
  customer: z.object({ id: z.string(), fullName: z.string() }),
  /** "Lý do RTO khai báo": the last failed-attempt reason the carrier reported. */
  declaredReason: z.string().nullable(),
  deliveryAttempts: z.number().int(),
  outboundFeeMinor: z.number().int(),
  returnFeeMinor: z.number().int(),
  /** Outbound + return: what one side pays (Figma "Tổng phí tranh chấp"). */
  disputedFeeMinor: z.number().int(),
  /** Cash on delivery: a refused parcel was never paid, so no refund can carry the fee. */
  isCod: z.boolean(),
  customerChargeMinor: z.number().int().nullable(),
  carrierCompensationMinor: z.number().int().nullable(),
  currencyCode: z.string(),
  note: z.string().nullable(),
  assessedAt: z.string().nullable(),
  createdAt: z.string(),
  calls: z.array(CarrierCallSchema),
  /** Customer messages of support tickets naming this order ("Phản ánh từ Khách hàng"). */
  customerReports: z.array(z.object({ body: z.string(), createdAt: z.string() })),
});

export class DisputeSummaryResponseDto extends createZodDto(
  z.object({ data: DisputeSummarySchema }),
) {}

export class DisputeCasePageResponseDto extends createZodDto(
  z.object({ data: z.array(DisputeCaseSchema), meta: PageMetaSchema }),
) {}

export class DisputeCaseResponseDto extends createZodDto(z.object({ data: DisputeCaseSchema })) {}

export class RtoAssessmentPageResponseDto extends createZodDto(
  z.object({ data: z.array(RtoAssessmentSchema), meta: PageMetaSchema }),
) {}

export class RtoAssessmentResponseDto extends createZodDto(
  z.object({ data: RtoAssessmentSchema }),
) {}

export type DisputeSummary = z.infer<typeof DisputeSummarySchema>;
export type DisputeCase = z.infer<typeof DisputeCaseSchema>;
export type DisputeEvidenceItem = z.infer<typeof DisputeEvidenceSchema>;
export type DisputeCaseAssessment = z.infer<typeof DisputeAssessmentSchema>;
export type RtoAssessmentView = z.infer<typeof RtoAssessmentSchema>;
export type CarrierCall = z.infer<typeof CarrierCallSchema>;
