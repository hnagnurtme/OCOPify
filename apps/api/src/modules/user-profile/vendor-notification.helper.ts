import { and, eq, inArray, isNull } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';

import { formatNotificationDeadline, formatNotificationVnd } from './order-notification.helper.js';

/** What the bell in the shop's workspace reports about money, disputes and parcels. */
export type VendorNotificationInput =
  | { event: 'NEW_ORDER'; subOrderCode: string; isCod: boolean }
  | { event: 'DISPUTE_OPENED'; subOrderCode: string; claimedAmountMinor: number }
  | {
      event: 'DISPUTE_REFUNDED';
      subOrderCode: string;
      refundAmountMinor: number;
      vendorBorneMinor: number;
    }
  | { event: 'DISPUTE_REJECTED'; subOrderCode: string }
  | { event: 'RETRIEVAL_ARRIVED'; subOrderCode: string; reviewBy: Date }
  | { event: 'RTO_ARRIVED'; subOrderCode: string }
  | {
      event: 'PAYOUT_PAID';
      paymentOrderCode: string;
      netAmountMinor: number;
      /** Shipping debt taken out of this payout (DR-0066). */
      deductionAmountMinor: number;
    };

type NotificationText = Pick<
  schema.NewUserNotification,
  'title' | 'content' | 'actionLink' | 'referenceId'
>;

/** The bell cuts a title to one line, so what happened comes before the long order code. */
export function buildVendorNotification(input: VendorNotificationInput): NotificationText {
  if (input.event === 'PAYOUT_PAID') {
    const link = {
      actionLink: '/vendor/finance',
      referenceId: `${input.paymentOrderCode}:PAYOUT_PAID`,
    };
    const net = formatNotificationVnd(input.netAmountMinor);
    const deduction = formatNotificationVnd(input.deductionAmountMinor);

    if (input.netAmountMinor === 0 && input.deductionAmountMinor > 0) {
      return {
        ...link,
        title: `Đã cấn trừ ${deduction} nợ cước`,
        content: `Tiền hàng kỳ này ${deduction} đã trừ hết vào nợ cước vận chuyển, nên không có tiền chuyển khoản (mã lệnh chi: ${input.paymentOrderCode}). Xem chi tiết tại trang Tài chính.`,
      };
    }
    const deducted =
      input.deductionAmountMinor > 0 ? `, đã trừ ${deduction} nợ cước vận chuyển` : '';
    return {
      ...link,
      title: `Sàn đã chi trả ${net}`,
      content: `Khoản chi trả ${net} đã được duyệt${deducted} (mã lệnh chi: ${input.paymentOrderCode}). Xem chi tiết tại trang Tài chính.`,
    };
  }

  const code = input.subOrderCode;
  const link = {
    actionLink: `/vendor/orders/${code}`,
    referenceId: `${code}:VENDOR_${input.event}`,
  };

  switch (input.event) {
    case 'NEW_ORDER':
      return {
        ...link,
        title: `Đơn hàng mới #${code}`,
        content: input.isCod
          ? `Khách vừa đặt đơn #${code}, thanh toán khi nhận hàng. Vui lòng xác nhận và chuẩn bị hàng.`
          : `Khách đã thanh toán đơn #${code}. Vui lòng xác nhận và chuẩn bị hàng trong 24 giờ.`,
      };
    case 'DISPUTE_OPENED':
      return {
        ...link,
        title: `Khách khiếu nại đơn #${code}`,
        content: `Khách yêu cầu hoàn ${formatNotificationVnd(input.claimedAmountMinor)}. Tiền của đơn này tạm giữ cho tới khi có phán quyết.`,
      };
    case 'DISPUTE_REFUNDED':
      return {
        ...link,
        title: `Đã hoàn tiền cho khách, đơn #${code}`,
        content: `Khiếu nại được chấp nhận, khách được hoàn ${formatNotificationVnd(input.refundAmountMinor)}. Phần gian hàng chịu: ${formatNotificationVnd(input.vendorBorneMinor)}.`,
      };
    case 'DISPUTE_REJECTED':
      return {
        ...link,
        title: `Khiếu nại bị bác, đơn #${code}`,
        content: `Khách không được hoàn tiền. Tiền của đơn #${code} hết tạm giữ và sẽ được chi trả theo kỳ.`,
      };
    case 'RETRIEVAL_ARRIVED':
      return {
        ...link,
        title: `Hàng thu hồi đã về, đơn #${code}`,
        content: `Kiểm tra và xác nhận trước ${formatNotificationDeadline(input.reviewBy)}. Quá hạn, hệ thống tự xác nhận hàng phải huỷ bỏ và hoàn tiền cho khách.`,
      };
    case 'RTO_ARRIVED':
      return {
        ...link,
        title: `Kiện chuyển hoàn đã về, đơn #${code}`,
        content: `Đơn #${code} giao không thành công và đã được trả về. Vui lòng kiểm tra và xác nhận đã nhận lại hàng.`,
      };
  }
}

/**
 * Tells the shop's OWNER and ADMIN members, in the caller's transaction. The
 * bell refreshes over SSE by itself: every caller also writes `sub_orders`,
 * `shipments` or `disputes`, whose triggers signal the shop on commit (DR-0069).
 */
export async function insertVendorNotification(
  tx: Tx,
  vendorId: string,
  input: VendorNotificationInput,
): Promise<void> {
  // Unit tests pass a bare transaction stub, as in `insertOrderLifecycleNotification`.
  if (typeof (tx as Partial<Tx>).selectDistinct !== 'function') return;

  const recipients = await tx
    .selectDistinct({ userId: schema.vendorMemberships.userId })
    .from(schema.vendorMemberships)
    .innerJoin(schema.users, eq(schema.users.id, schema.vendorMemberships.userId))
    .where(
      and(
        eq(schema.vendorMemberships.vendorId, vendorId),
        inArray(schema.vendorMemberships.role, ['OWNER', 'ADMIN']),
        eq(schema.vendorMemberships.status, 'ACTIVE'),
        isNull(schema.users.deletedAt),
      ),
    );
  if (recipients.length === 0) return;

  const text = buildVendorNotification(input);
  await tx.insert(schema.userNotifications).values(
    recipients.map(({ userId }) => ({
      userId,
      category: 'ORDER' as const,
      actionType: 'VIEW_ORDER' as const,
      ...text,
    })),
  );
}
