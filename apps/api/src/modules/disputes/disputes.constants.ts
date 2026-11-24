/**
 * Constants of the Cán bộ Phân xử desk (`plan/10-platform-staff-roles.md`
 * §2.3, DR-0046). The intake rules (150k, 2 per 12 months, 2 hours) live in
 * `payments/refunds/dispute-intake.ts` because filing a refund opens the
 * dispute in the refund's transaction; they are re-exported here.
 */
export {
  DISPUTE_INTAKE_REASONS as DISPUTE_REASONS,
  FAST_REFUND_QUOTA,
  FAST_REFUND_WINDOW_MONTHS,
  FAST_TRACK_AUTO_RESOLVE_MS,
  SMALL_CLAIM_THRESHOLD_MINOR,
} from '@/modules/payments/index.js';

/** Day boundaries ("so với hôm qua") are read in this zone, not in UTC. */
export const DISPUTE_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Vietnam has no daylight saving, so one literal offset is exact. */
export const DISPUTE_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const CURRENCY_CODE = 'VND';

/** Every `disputes.status` (DR-0047). */
export const DISPUTE_STATUSES = [
  'PENDING',
  'APPROVED_NO_RETURN',
  'APPROVED_WITH_RETURN',
  'RETRIEVING',
  'REJECTED',
] as const;

export const DISPUTE_REASON_CODES = [
  'QUALITY_ISSUE',
  'DAMAGED',
  'WRONG_ITEM',
  'MISSING_ITEM',
  'NEAR_EXPIRY',
  'OTHER',
] as const;

export const DISPUTE_EVIDENCE_KINDS = [
  'PRODUCT_PHOTO',
  'PACKAGING_PHOTO',
  'EXPIRY_LABEL',
  'UNBOXING_VIDEO',
  'CHAT_SCREENSHOT',
  'OTHER',
] as const;

/** The three Figma buttons (`399:19857`), now three real outcomes (DR-0046 §6). */
export const DISPUTE_DECISIONS = [
  'APPROVE_CUSTOMER_DISPOSES',
  'APPROVE_WITH_RETURN',
  'REJECT',
] as const;
export type DisputeDecision = (typeof DISPUTE_DECISIONS)[number];

export const DISPUTE_AUDIT_ACTION = 'DISPUTE_DECIDED';
export const RTO_AUDIT_ACTION = 'RTO_ASSESSED';

/**
 * Q51: the auto-refund job runs every ten minutes. TODO(Q51): a case is
 * refunded up to ten minutes after its two hours are up.
 */
export const AUTO_RESOLVE_JOB_INTERVAL_MS = 10 * 60 * 1000;

/** First sweep after boot, so a restart does not wait a full interval. */
export const AUTO_RESOLVE_JOB_FIRST_DELAY_MS = 30 * 1000;

/** Cases (and RTO shipments) handled per sweep; the next sweep takes the rest. */
export const JOB_BATCH_SIZE = 20;

/** What the job writes as `decision_note` for a case it refunds (`SYSTEM_CRON`). */
export const SYSTEM_CRON_DECISION_NOTE =
  'Hệ thống tự động hoàn tiền: ca giá trị nhỏ, không trả hàng, quá 2 giờ chưa có phán quyết (Q51).';

/**
 * "Bưu tá chậm đi thu hồi hàng / Quá 48h" (Figma `397:18980`): a return
 * waybill still `READY_TO_PICK` this long after the decision.
 */
export const RETRIEVAL_OVERDUE_MS = 48 * 60 * 60 * 1000;

/** DR-0057 A4: the desk has three days from the parcel's return to rule; then the system rules customer fault. */
export const RTO_DECIDE_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * DR-0057 A5 (spec 7.2): the return leg is billed at half the outbound fee
 * until the carrier reports its own (`Fee` of the GHN webhook, DR-0050).
 */
export const RTO_RETURN_FEE_RATIO_BPS = 5000;

/** What the job writes as the note of an RTO it rules after the deadline. */
export const SYSTEM_RTO_VERDICT_NOTE =
  'Hệ thống tự kết luận lỗi khách: quá 3 ngày kể từ khi hàng hoàn về mà chưa có thẩm định (DR-0057 A4).';

/** DR-0057 B6: the buyer hands the goods to the courier within 48 hours of approval. */
export const RETRIEVAL_PICKUP_WINDOW_MS = 48 * 60 * 60 * 1000;

/** DR-0057 B5: the vendor inspects the retrieved goods within 48 hours of arrival. */
export const VENDOR_REVIEW_WINDOW_MS = 48 * 60 * 60 * 1000;

/** Spec 7.1 (DR-0057 B7): a case undecided after 7 days approves itself. */
export { DISPUTE_DECIDE_WINDOW_MS } from '@/modules/payments/index.js';

export const SYSTEM_RETRIEVAL_NOT_PICKED_NOTE =
  'Hệ thống bác khiếu nại: quá 48 giờ khách chưa giao hàng cho bưu tá thu hồi (DR-0057 B6).';

export const SYSTEM_VENDOR_REVIEW_NOTE =
  'Hệ thống xác nhận thay cửa hàng: quá 48 giờ kể từ khi hàng thu hồi về tới cửa hàng mà chưa có phản hồi (DR-0057 B5).';

export const SYSTEM_DECIDE_DEADLINE_NOTE =
  'Hệ thống tự duyệt: quá 7 ngày kể từ khi mở khiếu nại mà chưa có phán quyết (spec 7.1, DR-0057 B7).';

/** Audit action of the vendor's (or the job's) receipt of retrieved goods. */
export const RETRIEVAL_AUDIT_ACTION = 'DISPUTE_RETRIEVAL_RECEIVED';

/** Shipments that come back to the vendor and need a "Thẩm định chuyển hoàn". */
export const RTO_SHIPPING_STATUSES = ['RETURNING', 'RETURNED'] as const;

export const RTO_STATUSES = ['PENDING', 'CUSTOMER_FAULT', 'CARRIER_FAULT', 'CLOSED'] as const;

/** The two Figma buttons of "Phân xử Cước phí RTO" (`399:20051`). */
export const RTO_VERDICTS = ['CUSTOMER_FAULT', 'CARRIER_FAULT'] as const;
export type RtoVerdict = (typeof RTO_VERDICTS)[number];

export const CARRIER_CALL_OUTCOMES = [
  'ANSWERED',
  'NO_ANSWER',
  'CUSTOMER_REFUSED',
  'WRONG_ADDRESS',
  'RESCHEDULED',
  'UNREACHABLE',
  'OTHER',
] as const;
