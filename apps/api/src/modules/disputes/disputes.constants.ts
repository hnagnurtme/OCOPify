/**
 * Constants of the Cán bộ Phân xử desk (`plan/10-platform-staff-roles.md`
 * §2.3, DR-0046).
 */

/** Day boundaries ("so với hôm qua") are read in this zone, not in UTC. */
export const DISPUTE_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Vietnam has no daylight saving, so one literal offset is exact. */
export const DISPUTE_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const CURRENCY_CODE = 'VND';

/**
 * The refund reasons a dispute officer arbitrates. Every other reason
 * (cancellations, SLA timeouts, late IPN) is settled by the system.
 */
export const DISPUTE_REASONS = ['QUALITY_DISPUTE', 'DISPUTE_WON'] as const;
export type DisputeReason = (typeof DISPUTE_REASONS)[number];

/**
 * A case is open while the refund is `PENDING` or `PROCESSING`. `requestRefund`
 * creates a bank-transfer case in `PROCESSING`, never `PENDING` (DR-0046 §1).
 */
export const OPEN_DISPUTE_STATUSES = ['PENDING', 'PROCESSING'] as const;

/**
 * Small-claim ceiling, inclusive (Q51: "ca ≤150k"). Figma writes "<150k"; the
 * decision wins. The auto-refund job that uses it is Pha 4f.
 * TODO(Q51): read from configuration when the job lands.
 */
export const SMALL_CLAIM_THRESHOLD_MINOR = 150_000;

/**
 * Shipments counted as "Đơn RTO chờ thẩm định". There is no `rto_assessments`
 * table yet, so every return shipment is still waiting.
 * TODO(plan10-3f): count unassessed rows of `rto_assessments` instead.
 */
export const RTO_SHIPPING_STATUSES = ['RETURNING', 'RETURNED'] as const;

/** The three Figma buttons, mapped onto the existing `approved` flag (DR-0046 §3). */
export const DISPUTE_DECISIONS = [
  'APPROVE_CUSTOMER_DISPOSES',
  'APPROVE_WITH_RETURN',
  'REJECT',
] as const;
export type DisputeDecision = (typeof DISPUTE_DECISIONS)[number];

export const DISPUTE_AUDIT_ACTION = 'DISPUTE_DECIDED';
