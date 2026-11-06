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
] as const;
export type RefundReasonValue = (typeof REFUND_REASONS)[number];

export const REFUND_STATUSES = ['PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED'] as const;
export type RefundStatusValue = (typeof REFUND_STATUSES)[number];

/** A refund nobody has finished: the "Nghiệp vụ cần xử lý" count. */
export const OPEN_REFUND_STATUSES = ['PENDING', 'PROCESSING'] as const;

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
