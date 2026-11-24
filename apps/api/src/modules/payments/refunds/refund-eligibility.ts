/**
 * When a buyer may still ask for a refund on a delivered package (spec 7.1,
 * DR-0057 B1): the package is `DELIVERED`, escrow still holds the money, and
 * fewer than 72 hours passed since delivery. Confirming "Đã nhận và hài lòng"
 * moves the package to `COMPLETED` and closes the right for good.
 *
 * The window equals the escrow hold, so a refund the buyer can ask for is never
 * one whose money already left for the vendor (DR-0057 C4).
 */
export const REFUND_REQUEST_WINDOW_MS = 72 * 60 * 60 * 1000;

export const REFUND_INELIGIBILITY_MESSAGES = {
  NOT_DELIVERED: 'Chỉ yêu cầu trả hàng / hoàn tiền được khi kiện hàng đã giao thành công.',
  ALREADY_CONFIRMED:
    'Bạn đã xác nhận "Đã nhận và hài lòng" cho kiện hàng này nên không thể mở yêu cầu trả hàng / hoàn tiền.',
  ALREADY_IN_PROGRESS: 'Kiện hàng này đang có yêu cầu trả hàng / hoàn tiền hoặc đã được hoàn tiền.',
  WINDOW_EXPIRED: 'Đã quá 72 giờ kể từ khi giao hàng, không thể mở yêu cầu trả hàng / hoàn tiền.',
  ESCROW_NOT_HELD: 'Khoản tiền của kiện hàng này không còn được sàn tạm giữ, không thể hoàn tiền.',
} as const;

export type RefundIneligibility = keyof typeof REFUND_INELIGIBILITY_MESSAGES;

export interface RefundEligibilityInput {
  status: string;
  escrowStatus: string;
  deliveredAt: Date | null;
}

/** The last instant a refund request is accepted, or `null` when it never will be. */
export function refundRequestDeadline(subOrder: RefundEligibilityInput): Date | null {
  if (subOrder.status !== 'DELIVERED' || subOrder.deliveredAt === null) return null;
  return new Date(subOrder.deliveredAt.getTime() + REFUND_REQUEST_WINDOW_MS);
}

/** `null` when the request is allowed, otherwise the first reason it is not. */
export function checkRefundRequestable(
  subOrder: RefundEligibilityInput,
  now: Date,
): RefundIneligibility | null {
  if (subOrder.status === 'COMPLETED') return 'ALREADY_CONFIRMED';
  if (
    subOrder.status === 'DISPUTED' ||
    subOrder.status === 'RETURNED' ||
    subOrder.escrowStatus === 'REFUNDED'
  ) {
    return 'ALREADY_IN_PROGRESS';
  }
  if (subOrder.status !== 'DELIVERED') return 'NOT_DELIVERED';
  if (subOrder.escrowStatus !== 'HOLDING') return 'ESCROW_NOT_HELD';
  const deadline = refundRequestDeadline(subOrder);
  if (deadline === null || now.getTime() > deadline.getTime()) return 'WINDOW_EXPIRED';
  return null;
}
