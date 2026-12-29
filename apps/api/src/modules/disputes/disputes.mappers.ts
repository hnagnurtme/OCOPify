import type { CarrierCallOutcome, SupportTicketMediaItem } from '@/core/database/schema/index.js';
import {
  FAST_REFUND_QUOTA,
  FAST_REFUND_WINDOW_MONTHS,
  SMALL_CLAIM_THRESHOLD_MINOR,
  assessDispute,
} from '@/modules/payments/index.js';

import { CURRENCY_CODE, DISPUTE_UTC_OFFSET_MS, MS_PER_DAY } from './disputes.constants.js';
import type {
  CarrierCallRow,
  DisputeCaseRow,
  DisputeEvidenceRow,
  RtoAssessmentRow,
  TicketEvidenceRow,
  TicketMessageRow,
} from './disputes.repository.js';
import type {
  DisputeCase,
  DisputeCaseAssessment,
  DisputeEvidenceItem,
  RtoAssessmentView,
} from './disputes.response.js';

/**
 * Pure mapping of the dispute desk: rows to response shapes, and the small
 * rules that need no database (DR-0046 §6). Kept apart so they are unit-tested
 * without a transaction.
 */

/** Midnight in `Asia/Ho_Chi_Minh` of the day `now` falls in, as an instant. */
export function startOfVietnamDay(now: Date): Date {
  const local = now.getTime() + DISPUTE_UTC_OFFSET_MS;
  return new Date(local - (local % MS_PER_DAY) - DISPUTE_UTC_OFFSET_MS);
}

/** The free-text `order_ref` values a support ticket may use for this case. */
export function orderRefsOf(rows: { orderCode: string; subOrderCode: string }[]): string[] {
  const refs = new Set<string>();
  for (const row of rows) {
    refs.add(row.orderCode);
    refs.add(row.subOrderCode);
  }
  return [...refs];
}

const VIDEO_URL = /\.(mp4|mov|webm|m4v)(\?|#|$)/i;

/**
 * Evidence filed with the complaint first (it has a kind), then media of
 * support tickets naming the sub-order or order, filed by the same customer.
 */
export function evidenceFor(
  row: DisputeCaseRow,
  filed: DisputeEvidenceRow[],
  tickets: TicketEvidenceRow[],
): DisputeEvidenceItem[] {
  const own: DisputeEvidenceItem[] = filed
    .filter((item) => item.disputeId === row.id && item.externalUrl !== null)
    .map((item) => {
      const url = item.externalUrl ?? '';
      return {
        type:
          item.kind === 'UNBOXING_VIDEO' || VIDEO_URL.test(url)
            ? ('VIDEO' as const)
            : ('IMAGE' as const),
        url,
        kind: item.kind,
        source: 'DISPUTE' as const,
      };
    });

  const refs = new Set([row.orderCode, row.subOrderCode]);
  const fromTickets = tickets
    .filter((ticket) => ticket.customerUserId === row.customerId && refs.has(ticket.orderRef))
    .flatMap((ticket) => ticket.media)
    .map((item: SupportTicketMediaItem) => ({
      type: item.type,
      url: item.url,
      kind: null,
      source: 'TICKET' as const,
    }));

  return [...own, ...fromTickets];
}

/**
 * "Đánh giá hệ thống" as of now. `quotaUsed` is recounted on read, so it can
 * differ from what the case had at intake; `isFastTrack` and `autoResolveAt`
 * are what intake stored and what the job acts on.
 */
export function assessmentFor(row: DisputeCaseRow, quotaUsed: number): DisputeCaseAssessment {
  const assessment = assessDispute({
    claimedAmountMinor: row.claimedAmountMinor,
    isReturnRequired: row.refundIsReturnRequired ?? false,
    reasonCode: row.reasonCode,
    quotaUsed,
  });
  return {
    smallClaimThresholdMinor: SMALL_CLAIM_THRESHOLD_MINOR,
    isSmallClaim: assessment.isSmallClaim,
    quotaUsed,
    quotaLimit: FAST_REFUND_QUOTA,
    quotaWindowMonths: FAST_REFUND_WINDOW_MONTHS,
    isQuotaExceeded: assessment.isQuotaExceeded,
    isNearExpiryException: row.isNearExpiryException,
    isFastTrack: row.isFastTrack,
    autoResolveAt: row.autoResolveAt?.toISOString() ?? null,
  };
}

export function toDisputeCase(
  row: DisputeCaseRow,
  evidence: DisputeEvidenceItem[],
  quotaUsed: number,
): DisputeCase {
  return {
    id: row.id,
    disputeCode: row.disputeCode,
    status: row.status,
    reasonCode: row.reasonCode,
    claimedAmountMinor: row.claimedAmountMinor,
    approvedAmountMinor: row.approvedAmountMinor,
    currencyCode: CURRENCY_CODE,
    isReturnRequired: row.refundIsReturnRequired ?? false,
    refund:
      row.refundId === null ||
      row.refundCode === null ||
      row.refundStatus === null ||
      row.refundDestinationType === null
        ? null
        : {
            id: row.refundId,
            code: row.refundCode,
            status: row.refundStatus,
            destinationType: row.refundDestinationType,
          },
    customerNote: row.description,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decidedByActor: row.decidedByActor,
    decisionNote: row.decisionNote,
    assessment: assessmentFor(row, quotaUsed),
    returnShipment:
      row.returnShipmentId === null ||
      row.returnTrackingCode === null ||
      row.returnShippingStatus === null
        ? null
        : {
            id: row.returnShipmentId,
            trackingCode: row.returnTrackingCode,
            shippingStatus: row.returnShippingStatus,
          },
    subOrder: {
      id: row.subOrderId,
      code: row.subOrderCode,
      status: row.subOrderStatus,
      escrowStatus: row.escrowStatus,
    },
    orderCode: row.orderCode,
    customer: { id: row.customerId, fullName: row.customerName },
    vendor: { id: row.vendorId, name: row.vendorName },
    evidence,
  };
}

/**
 * The mock carrier writes a failed attempt as free text (`deliveryAttempts[].reason`).
 * Q53: map it onto a call outcome. TODO(Q53): a real carrier API reports the
 * outcome itself.
 */
export function outcomeFromReason(reason: string): CarrierCallOutcome {
  const text = reason.toLowerCase();
  if (text.includes('từ chối') || text.includes('refus')) return 'CUSTOMER_REFUSED';
  if (text.includes('địa chỉ') || text.includes('address')) return 'WRONG_ADDRESS';
  if (text.includes('hẹn') || text.includes('giao lại') || text.includes('reschedul')) {
    return 'RESCHEDULED';
  }
  if (text.includes('không liên lạc') || text.includes('thuê bao') || text.includes('unreach')) {
    return 'UNREACHABLE';
  }
  if (text.includes('không nghe') || text.includes('máy bận') || text.includes('no answer')) {
    return 'NO_ANSWER';
  }
  return 'OTHER';
}

/** One call per failed attempt the mock carrier recorded on the shipment. */
export function callsFromAttempts(
  attempts: { attemptNo: number; occurredAt: string; reason: string }[] | null,
): { calledAt: Date; outcome: CarrierCallOutcome; note: string }[] {
  return (attempts ?? [])
    .map((attempt) => ({
      calledAt: new Date(attempt.occurredAt),
      outcome: outcomeFromReason(attempt.reason),
      note: attempt.reason,
    }))
    .filter((call) => !Number.isNaN(call.calledAt.getTime()));
}

export function toRtoView(
  row: RtoAssessmentRow,
  calls: CarrierCallRow[],
  messages: TicketMessageRow[],
): RtoAssessmentView {
  const attempts = row.shipmentAttempts ?? [];
  const refs = new Set([row.orderCode, row.subOrderCode]);
  return {
    id: row.id,
    status: row.status,
    shipment: {
      id: row.shipmentId,
      trackingCode: row.trackingCode,
      carrierCode: row.carrierCode,
      shippingStatus: row.shippingStatus,
    },
    subOrder: { id: row.subOrderId, code: row.subOrderCode },
    orderCode: row.orderCode,
    vendor: { id: row.vendorId, name: row.vendorName },
    customer: { id: row.customerId, fullName: row.customerName },
    declaredReason: attempts.at(-1)?.reason ?? null,
    deliveryAttempts: row.deliveryAttempts,
    outboundFeeMinor: row.outboundFeeMinor,
    returnFeeMinor: row.returnFeeMinor,
    disputedFeeMinor: row.outboundFeeMinor + row.returnFeeMinor,
    isCod: row.paymentMethod === 'COD',
    customerChargeMinor: row.customerChargeMinor,
    carrierCompensationMinor: row.carrierCompensationMinor,
    currencyCode: CURRENCY_CODE,
    note: row.note,
    assessedAt: row.assessedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    calls: calls
      .filter((call) => call.rtoAssessmentId === row.id)
      .map((call) => ({
        id: call.id,
        calledAt: call.calledAt.toISOString(),
        outcome: call.outcome,
        durationSeconds: call.durationSeconds,
        note: call.note,
        source: call.source,
      })),
    customerReports: messages
      .filter((message) => message.customerUserId === row.customerId && refs.has(message.orderRef))
      .map((message) => ({ body: message.body, createdAt: message.createdAt.toISOString() })),
  };
}

export function toPageMeta(
  page: number,
  limit: number,
  total: number,
): { page: number; limit: number; total: number; totalPages: number } {
  return { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
}
