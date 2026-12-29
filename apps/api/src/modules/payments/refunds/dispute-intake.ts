import { randomInt } from 'node:crypto';

import { and, eq, ne, sql, type SQL } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { insertVendorNotification } from '@/modules/user-profile/index.js';

/**
 * Opening a `disputes` row when a customer files a quality complaint
 * (`plan/10` step 4f, DR-0046 §6). It lives next to `RefundService` because it
 * must share the refund's transaction, and `payments` cannot import the
 * `disputes` module (that one imports `payments`). The dispute desk reads the
 * same rules through the `payments` index.
 */

/** Refund reasons a dispute officer arbitrates. Every other reason is settled by the system. */
export const DISPUTE_INTAKE_REASONS = [
  'QUALITY_DISPUTE',
  'DISPUTE_WON',
  'PERISHABLE_DAMAGED',
  'GOODS_RETURNED',
] as const;

export function defaultDisputeReasonCode(reason: DisputeIntakeReason): schema.DisputeReasonCode {
  switch (reason) {
    case 'PERISHABLE_DAMAGED':
      return 'DAMAGED';
    case 'GOODS_RETURNED':
      return 'WRONG_ITEM';
    case 'QUALITY_DISPUTE':
    case 'DISPUTE_WON':
      return 'QUALITY_ISSUE';
  }
}

/**
 * Small-claim ceiling, inclusive (Q51: "ca ≤150k"; Figma writes "<150k", the
 * decision wins). TODO(Q51): move to configuration if the threshold changes.
 */
export const SMALL_CLAIM_THRESHOLD_MINOR = 150_000;

/** Q51: a fast-track case is refunded by the system two hours after filing. TODO(Q51). */
export const FAST_TRACK_AUTO_RESOLVE_MS = 2 * 60 * 60 * 1000;

/** Spec 7.1 (DR-0057 B7): undecided after 7 days, a case approves itself. */
export const DISPUTE_DECIDE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** DR-0057 B5: the vendor inspects the retrieved goods within 48 hours of arrival. */
export const VENDOR_REVIEW_WINDOW_MS = 48 * 60 * 60 * 1000;

/**
 * Q52: at most two fast refunds (no return) per customer in a rolling twelve
 * months, counted by `buyer_id` (Q52's `customer_user_id`, DR-0047).
 * TODO(Q52): both numbers are business rules that may change.
 */
export const FAST_REFUND_QUOTA = 2;
export const FAST_REFUND_WINDOW_MONTHS = 12;

export type DisputeIntakeReason = (typeof DISPUTE_INTAKE_REASONS)[number];

export function isDisputeIntakeReason(reason: string): reason is DisputeIntakeReason {
  return (DISPUTE_INTAKE_REASONS as readonly string[]).includes(reason);
}

export interface DisputeAssessmentInput {
  claimedAmountMinor: number;
  isReturnRequired: boolean;
  reasonCode: schema.DisputeReasonCode;
  /** Fast refunds the customer already used in the window, this case excluded. */
  quotaUsed: number;
}

export interface DisputeAssessment {
  isSmallClaim: boolean;
  isQuotaExceeded: boolean;
  /**
   * The Q52 near-expiry exception (the goods cannot wait for a return trip).
   * Always `false` today: it must be proven from server-side data (lot expiry
   * against the delivery date), and no table stores a lot's expiry date
   * (`product_variants.shelf_life_days` alone does not date the parcel). The
   * customer's own `NEAR_EXPIRY` reason is not trusted to skip the quota
   * (DR-0046 §6). TODO(Q52): derive it once lot expiry is stored.
   */
  isNearExpiryException: boolean;
  /** Small claim, no return, inside the quota, not a near-expiry claim: the Q51 job refunds it. */
  isFastTrack: boolean;
}

/**
 * The "Đánh giá hệ thống" box (Figma `400:20148`): 150k, 2 per 12 months.
 * A `NEAR_EXPIRY` claim is never fast-tracked: the reason is chosen by the
 * customer, so an officer checks the expiry label before any refund
 * (DR-0046 §6, TODO(Q52)).
 */
export function assessDispute(input: DisputeAssessmentInput): DisputeAssessment {
  const isSmallClaim = input.claimedAmountMinor <= SMALL_CLAIM_THRESHOLD_MINOR;
  const isQuotaExceeded = input.quotaUsed >= FAST_REFUND_QUOTA;
  const isNearExpiryClaim = input.reasonCode === 'NEAR_EXPIRY';
  const isNearExpiryException = false;
  const isFastTrack =
    isSmallClaim && !input.isReturnRequired && !isQuotaExceeded && !isNearExpiryClaim;
  return { isSmallClaim, isQuotaExceeded, isNearExpiryException, isFastTrack };
}

/** `now` minus twelve calendar months: the start of the Q52 rolling window. */
export function quotaWindowStart(now: Date): Date {
  const start = new Date(now.getTime());
  start.setUTCMonth(start.getUTCMonth() - FAST_REFUND_WINDOW_MONTHS);
  return start;
}

/**
 * A dispute that uses one of the customer's Q52 fast refunds: refunded
 * without a return, or fast-track and still waiting for the job (it will be
 * refunded unless an officer steps in), created inside the rolling window.
 */
export function fastRefundInWindow(now: Date): SQL {
  return sql`(${schema.disputes.createdAt} >= ${quotaWindowStart(now).toISOString()}::timestamptz AND (${schema.disputes.status} = 'APPROVED_NO_RETURN' OR (${schema.disputes.status} = 'PENDING' AND ${schema.disputes.isFastTrack})))`;
}

/**
 * Serializes Q52 quota decisions of one customer: a transaction-scoped
 * advisory lock keyed by `buyer_id`, released at commit or rollback. Taken
 * before `countFastRefundsInWindow` in the transaction that inserts the
 * dispute, so two concurrent filings cannot both read "1 used" and both be
 * fast-tracked. The first key namespaces the lock away from other
 * `hashtext` users.
 */
export async function lockFastRefundQuota(tx: Tx, buyerId: string): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext('dispute-fast-refund-quota'), hashtext(${buyerId}))`,
  );
}

/**
 * Fast refunds of one customer in the window: cases refunded without a return,
 * plus fast-track cases still waiting for the job (they will be refunded
 * unless an officer steps in). `excludeId` leaves the case being shown out.
 */
export async function countFastRefundsInWindow(
  tx: Tx,
  buyerId: string,
  now: Date,
  excludeId?: string,
): Promise<number> {
  const conditions: SQL[] = [eq(schema.disputes.buyerId, buyerId), fastRefundInWindow(now)];
  if (excludeId !== undefined) conditions.push(ne(schema.disputes.id, excludeId));

  const rows = await tx
    .select({ total: sql<number>`COUNT(*)::int` })
    .from(schema.disputes)
    .where(and(...conditions));
  return rows[0]?.total ?? 0;
}

/**
 * Evidence is stored by URL. `https://` is always accepted; `http://` only
 * under the configured public media domain, which is how the local MinIO
 * serves uploads. Any other URL is refused.
 */
export function isAcceptedEvidenceUrl(url: string, publicDomain?: string): boolean {
  if (url.startsWith('https://')) return true;
  if (!publicDomain?.startsWith('http://')) return false;
  const prefix = publicDomain.endsWith('/') ? publicDomain : `${publicDomain}/`;
  return url.startsWith(prefix);
}

const VIDEO_EXTENSION = /\.(mp4|mov|webm|m4v)(\?|#|$)/i;

export interface OpenDisputeInput {
  refund: schema.Refund;
  subOrder: schema.SubOrder;
  reasonCode: schema.DisputeReasonCode;
  /** `RequestRefundDto.evidenceImages`; only URLs `isAcceptedEvidenceUrl` accepts are kept. */
  evidenceUrls: readonly string[];
  /** `R2_PUBLIC_DOMAIN`; lets an `http://` URL under it count as evidence (local MinIO). */
  publicDomain?: string | undefined;
  now: Date;
}

/**
 * Inserts the dispute (and its evidence) for a refund the customer just
 * filed, in the refund's transaction, holding the customer's quota lock
 * until that transaction ends. The evaluator decides fast-track; the
 * Q51 job refunds a fast-track case at `auto_resolve_at`.
 */
export async function openDisputeForRefund(
  tx: Tx,
  input: OpenDisputeInput,
): Promise<schema.Dispute> {
  const { refund, subOrder, now } = input;
  // Count and insert under one per-buyer lock (Q52 quota race).
  await lockFastRefundQuota(tx, refund.buyerId);
  const quotaUsed = await countFastRefundsInWindow(tx, refund.buyerId, now);
  const assessment = assessDispute({
    claimedAmountMinor: refund.amountMinor,
    isReturnRequired: refund.isReturnRequired,
    reasonCode: input.reasonCode,
    quotaUsed,
  });

  const [dispute] = await tx
    .insert(schema.disputes)
    .values({
      disputeCode: `DSP-${subOrder.subOrderCode}-${String(randomInt(1000, 9999))}`,
      subOrderId: subOrder.id,
      vendorId: subOrder.vendorId,
      buyerId: refund.buyerId,
      refundId: refund.id,
      reasonCode: input.reasonCode,
      description: refund.notes,
      claimedAmountMinor: refund.amountMinor,
      isFastTrack: assessment.isFastTrack,
      isNearExpiryException: assessment.isNearExpiryException,
      autoResolveAt: assessment.isFastTrack
        ? new Date(now.getTime() + FAST_TRACK_AUTO_RESOLVE_MS)
        : null,
      decideByAt: new Date(now.getTime() + DISPUTE_DECIDE_WINDOW_MS),
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  if (!dispute) throw new Error('Không thể mở hồ sơ tranh chấp.');

  const evidence = input.evidenceUrls
    .filter((url) => isAcceptedEvidenceUrl(url, input.publicDomain))
    .map((url): schema.NewDisputeEvidence => ({
      disputeId: dispute.id,
      // The customer form does not classify photos; a video is told apart by extension.
      kind: VIDEO_EXTENSION.test(url) ? 'UNBOXING_VIDEO' : 'OTHER',
      submittedBySide: 'BUYER',
      submittedByUserId: refund.buyerId,
      externalUrl: url,
    }));
  if (evidence.length > 0) await tx.insert(schema.disputeEvidence).values(evidence);

  await insertVendorNotification(tx, subOrder.vendorId, {
    event: 'DISPUTE_OPENED',
    subOrderCode: subOrder.subOrderCode,
    claimedAmountMinor: refund.amountMinor,
  });

  return dispute;
}
