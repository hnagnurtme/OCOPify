/**
 * Constants of the finance desk read surface (`plan/10-platform-staff-roles.md`
 * §2.2, DR-0045).
 */

/** Every day boundary of the desk is read in this zone, not in UTC. */
export const FINANCE_TIME_ZONE = 'Asia/Ho_Chi_Minh';

/** Vietnam has no daylight saving, so one literal offset is exact. */
export const FINANCE_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;

export const CURRENCY_CODE = 'VND';

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The summary window when `from`/`to` are absent. */
export const DEFAULT_PERIOD_DAYS = 30;

/** Same ceiling as the platform dashboard: one year of ledger is enough. */
export const MAX_PERIOD_DAYS = 366;

/** "Báo cáo 7 ngày gần nhất" of Figma `282:9562`. */
export const DEFAULT_FLOW_DAYS = 7;
export const MAX_FLOW_DAYS = 31;

/** Rows of "Hoạt động Ký quỹ gần nhất". */
export const RECENT_ACTIVITY_LIMIT = 5;

export const ESCROW_STATUSES = ['HOLDING', 'FROZEN', 'RELEASED', 'REFUNDED'] as const;
export type EscrowStatusValue = (typeof ESCROW_STATUSES)[number];

export const PAYOUT_STATUSES = ['HOLDING', 'ELIGIBLE', 'PROCESSING', 'PAID', 'ON_HOLD'] as const;
export type PayoutStatusValue = (typeof PAYOUT_STATUSES)[number];

export const SUB_ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PACKING',
  'SHIPPING',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
  'DISPUTED',
  'RETURNED',
] as const;
export type SubOrderStatusValue = (typeof SUB_ORDER_STATUSES)[number];

export const REFUND_REASONS = [
  'USER_CANCEL',
  'VENDOR_REJECT',
  'SLA_TIMEOUT',
  'LATE_IPN_NO_STOCK',
  'DISPUTE_WON',
  'PERISHABLE_DAMAGED',
  'GOODS_RETURNED',
  'QUALITY_DISPUTE',
  'RTO_RETURNED',
] as const;
export type RefundReasonValue = (typeof REFUND_REASONS)[number];

export const REFUND_STATUSES = ['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED'] as const;
export type RefundStatusValue = (typeof REFUND_STATUSES)[number];

/** A refund nobody has finished: the "Nghiệp vụ cần xử lý" count. */
export const OPEN_REFUND_STATUSES = ['PENDING', 'PROCESSING'] as const;

/**
 * What an open refund is waiting for, in the order the steps happen: the desk's
 * verdict, then (when goods come back, DR-0057 B2-B4) the courier's pickup, the
 * trip to the shop and the shop's receipt. `RTO_VERDICT` is the failed-delivery
 * branch (DR-0057 A3).
 */
export const REFUND_WAITING_STEPS = [
  'DISPUTE_DECISION',
  'RETURN_PICKUP',
  'RETURN_TRANSIT',
  'VENDOR_RECEIPT',
  'RTO_VERDICT',
] as const;
export type RefundWaitingStep = (typeof REFUND_WAITING_STEPS)[number];

export const REFUND_DESTINATION_TYPES = [
  'ORIGINAL_PAYMENT',
  'BANK_ACCOUNT',
  'PLATFORM_VOUCHER',
] as const;

/** Entry types that can touch `PLATFORM_ESCROW` (financial-ledger.service.ts). */
export const ESCROW_ACTIVITY_TYPES = [
  'PAYMENT_IN_ESCROW',
  'ESCROW_RELEASE_TO_VENDOR',
  'REFUND_OUT',
  'COD_ESCROW_ALLOCATED',
] as const;
export type EscrowActivityType = (typeof ESCROW_ACTIVITY_TYPES)[number];

/* ------------------------------------------------- Pha 4 (4c, 4d, 4e, Q50) */

/** Audit actions of the finance desk. One name per act, read back by the UI. */
export const FINANCE_AUDIT_ACTIONS = {
  ESCROW_FROZEN: 'FINANCE_ESCROW_FROZEN',
  ESCROW_UNFROZEN: 'FINANCE_ESCROW_UNFROZEN',
  PAYOUT_BATCH_CREATED: 'FINANCE_PAYOUT_BATCH_CREATED',
  PAYOUT_BATCH_LOCKED: 'FINANCE_PAYOUT_BATCH_LOCKED',
  PAYOUT_BATCH_CANCELLED: 'FINANCE_PAYOUT_BATCH_CANCELLED',
  PAYOUT_ITEM_PAID: 'FINANCE_PAYOUT_ITEM_PAID',
  PAYOUT_ITEM_HELD: 'FINANCE_PAYOUT_ITEM_HELD',
  REFUND_ALLOCATED: 'FINANCE_REFUND_ALLOCATED',
  RTO_DEBT_RECORDED: 'FINANCE_RTO_DEBT_RECORDED',
  SHIPPING_ADJUSTMENT_CREATED: 'FINANCE_SHIPPING_ADJUSTMENT_CREATED',
  SHIPPING_ADJUSTMENT_DEDUCTED: 'FINANCE_SHIPPING_ADJUSTMENT_DEDUCTED',
  SHIPPING_ADJUSTMENT_DISPUTED: 'FINANCE_SHIPPING_ADJUSTMENT_DISPUTED',
  SHIPPING_ADJUSTMENT_WAIVED: 'FINANCE_SHIPPING_ADJUSTMENT_WAIVED',
  TAX_ISSUE_RESOLVED: 'FINANCE_TAX_ISSUE_RESOLVED',
  TAX_VALIDATION_RUN: 'FINANCE_TAX_VALIDATION_RUN',
  TAX_EXPORTED: 'FINANCE_TAX_EXPORTED',
} as const;

/**
 * The escrow scheduler's 72-hour hold (`escrow-scheduler.service.ts`). A payout
 * batch draws only sub-orders past it, so the batch and the scheduler agree
 * on what "eligible" means.
 */
export const ESCROW_HOLD_MS = 72 * 60 * 60 * 1000;

export const PAYOUT_BATCH_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'PAID',
  'CANCELLED',
] as const;
export type PayoutBatchStatusValue = (typeof PAYOUT_BATCH_STATUSES)[number];

export const PAYOUT_ITEM_STATUSES = ['PENDING', 'APPROVED', 'PAID', 'FAILED', 'ON_HOLD'] as const;
export type PayoutItemStatusValue = (typeof PAYOUT_ITEM_STATUSES)[number];

/** Items still waiting for the accountant: approval accepts these two. */
export const OPEN_PAYOUT_ITEM_STATUSES = ['PENDING', 'ON_HOLD'] as const;

/** "Đơn lẻ và hàng loạt": one request approves at most this many lines. */
export const MAX_PAYOUT_APPROVAL_ITEMS = 100;

/** A batch covers at most one quarter of deliveries. */
export const MAX_PAYOUT_PERIOD_DAYS = 92;

/** Spec 6.4: the system draws a batch on these days of the month (Vietnam time). */
export const PAYOUT_DAYS_OF_MONTH: readonly number[] = [1, 15];

/** How often the batch job looks whether today is a payout day. */
export const PAYOUT_BATCH_SWEEP_MS = 60 * 60 * 1000;

export const REFUND_SCOPES = ['FULL', 'PARTIAL'] as const;
export type RefundScopeValue = (typeof REFUND_SCOPES)[number];

export const SHIPPING_ADJUSTMENT_STATUSES = ['PENDING', 'DEDUCTED', 'DISPUTED', 'WAIVED'] as const;
export type ShippingAdjustmentStatusValue = (typeof SHIPPING_ADJUSTMENT_STATUSES)[number];

export const RTO_ASSESSMENT_STATUSES = [
  'PENDING',
  'CUSTOMER_FAULT',
  'CARRIER_FAULT',
  'CLOSED',
] as const;
export type RtoAssessmentStatusValue = (typeof RTO_ASSESSMENT_STATUSES)[number];

/** Dispute statuses that still hold a case open (`uq_disputes_open_sub_order`). */
export const OPEN_DISPUTE_STATUSES = ['PENDING', 'APPROVED_WITH_RETURN', 'RETRIEVING'] as const;

export const TAX_VALIDATION_FIELDS = ['TAX_ID', 'CCCD', 'BANK_ACCOUNT', 'ADDRESS'] as const;
export type TaxValidationFieldValue = (typeof TAX_VALIDATION_FIELDS)[number];

export const TAX_VALIDATION_SEVERITIES = ['ERROR', 'WARNING'] as const;
export type TaxValidationSeverityValue = (typeof TAX_VALIDATION_SEVERITIES)[number];

export const TAX_ISSUE_STATUSES = ['OPEN', 'RESOLVED', 'IGNORED'] as const;
export type TaxIssueStatusValue = (typeof TAX_ISSUE_STATUSES)[number];

/** Q54: Excel only. TODO(tax-xml-format): add 'XML' with its migration and template. */
export const TAX_EXPORT_FORMATS = ['EXCEL'] as const;

export const TAX_EXPORT_STATUSES = ['PENDING', 'COMPLETED', 'FAILED'] as const;

/** `YYYY-Qn`, the shape `ck_tax_exports_period_quarter` accepts. */
export const QUARTER_PATTERN = /^\d{4}-Q[1-4]$/;

/**
 * Withholding a platform declares for a household business (hộ kinh doanh):
 * 1% VAT and 0.5% PIT of revenue, in basis points.
 * TODO(plan10-finance-tax-rates): rates come from the accountant, not Figma;
 * change here when the rule changes. Other entity types self-declare.
 */
export const HOUSEHOLD_VAT_BPS = 100;
export const HOUSEHOLD_PIT_BPS = 50;

/** Interval of the tax-data sweep job (4e). */
export const TAX_VALIDATION_SWEEP_MS = 6 * 60 * 60 * 1000;

export const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
