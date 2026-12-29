import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';

export type OrderNotificationTriggerEvent =
  | 'ORDER_CONFIRMED'
  | 'ORDER_PACKING'
  | 'ORDER_SHIPPING'
  | 'ORDER_OUT_FOR_DELIVERY'
  | 'ORDER_DELIVERED'
  | 'ORDER_DELIVERY_FAILED'
  | 'ORDER_RETURNING'
  | 'ORDER_REFUNDED'
  | 'ORDER_DISPUTE_RETURN_REQUIRED'
  | 'ORDER_DISPUTE_REJECTED';

export interface BuildOrderNotificationInput {
  userId: string;
  orderCode: string;
  subOrderCode?: string;
  event: OrderNotificationTriggerEvent;
  trackingCode?: string | null;
  refundAmountMinor?: number | null;
  voucherCode?: string | null;
  referenceId?: string | null;
  /** Carrier's reason for a failed attempt, or the desk's note on a rejected dispute. */
  reason?: string | null;
  /** When the buyer must have handed the goods to the courier. */
  dueAt?: Date | null;
}

export function formatNotificationVnd(amountMinor: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.max(0, Math.round(amountMinor)))}₫`;
}

/** "14:30 31/12/2026", in Vietnam time whatever zone the server runs in. */
export function formatNotificationDeadline(at: Date): string {
  const options = { timeZone: 'Asia/Ho_Chi_Minh' } as const;
  const time = at.toLocaleTimeString('vi-VN', { ...options, hour: '2-digit', minute: '2-digit' });
  const day = at.toLocaleDateString('vi-VN', {
    ...options,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${time} ${day}`;
}

export function deriveOrderCodeFromSubOrderCode(subOrderCode: string): string {
  return subOrderCode.replace(/-(?:P)?\d+$/i, '');
}

export function buildOrderLifecycleNotification(
  input: BuildOrderNotificationInput,
): schema.NewUserNotification {
  const displayCode = input.subOrderCode ?? input.orderCode;
  const actionLink = `/orders/${input.orderCode}`;

  switch (input.event) {
    case 'ORDER_CONFIRMED':
      return {
        userId: input.userId,
        category: 'ORDER',
        title: `Đơn hàng #${displayCode} đã được xác nhận`,
        content: `Cửa hàng đã tiếp nhận đơn hàng #${displayCode} và đang chuẩn bị sản phẩm cho bạn.`,
        actionType: 'VIEW_ORDER',
        actionLink,
        referenceId: input.referenceId ?? `${displayCode}:CONFIRMED`,
        isRead: false,
      };

    case 'ORDER_PACKING':
      return {
        userId: input.userId,
        category: 'ORDER',
        title: `Đơn hàng #${displayCode} đang được đóng gói`,
        content: `Cửa hàng đang đóng gói kiện hàng #${displayCode} và sẵn sàng bàn giao cho đơn vị vận chuyển.`,
        actionType: 'VIEW_ORDER',
        actionLink,
        referenceId: input.referenceId ?? `${displayCode}:PACKING`,
        isRead: false,
      };

    case 'ORDER_SHIPPING': {
      const trackingInfo = input.trackingCode ? ` (Mã vận đơn: ${input.trackingCode})` : '';
      return {
        userId: input.userId,
        category: 'ORDER',
        title: `Bưu tá đã nhận đơn hàng #${displayCode}`,
        content: `Đơn vị vận chuyển đã lấy kiện hàng #${displayCode}${trackingInfo} và đang trên đường giao đến bạn.`,
        actionType: 'VIEW_ORDER',
        actionLink,
        referenceId: input.referenceId ?? `${displayCode}:SHIPPING`,
        isRead: false,
      };
    }

    case 'ORDER_OUT_FOR_DELIVERY': {
      const trackingInfo = input.trackingCode ? ` (Mã vận đơn: ${input.trackingCode})` : '';
      return {
        userId: input.userId,
        category: 'ORDER',
        title: `Đơn hàng #${displayCode} đang giao đến bạn`,
        content: `Bưu tá đang giao kiện hàng #${displayCode}${trackingInfo} đến địa chỉ của bạn. Vui lòng chú ý điện thoại nhận hàng.`,
        actionType: 'VIEW_ORDER',
        actionLink,
        referenceId: input.referenceId ?? `${displayCode}:OUT_FOR_DELIVERY`,
        isRead: false,
      };
    }

    case 'ORDER_DELIVERED':
      return {
        userId: input.userId,
        category: 'ORDER',
        title: `Giao hàng thành công đơn #${displayCode}`,
        content: `Kiện hàng #${displayCode} đã được giao thành công. Vui lòng kiểm tra sản phẩm trong vòng 72 giờ trước khi hệ thống tự động tất toán cho cửa hàng.`,
        actionType: 'VIEW_ORDER',
        actionLink,
        referenceId: input.referenceId ?? `${displayCode}:DELIVERED`,
        isRead: false,
      };

    case 'ORDER_DELIVERY_FAILED': {
      const reasonText = input.reason ? ` Lý do: ${input.reason}.` : '';
      return {
        userId: input.userId,
        category: 'ORDER',
        title: `Giao hàng chưa thành công đơn #${displayCode}`,
        content: `Bưu tá chưa giao được kiện hàng #${displayCode}.${reasonText} Đơn vị vận chuyển sẽ giao lại; sau 3 lần không thành công kiện hàng sẽ được chuyển hoàn về cửa hàng.`,
        actionType: 'VIEW_ORDER',
        actionLink,
        referenceId: input.referenceId ?? `${displayCode}:DELIVERY_FAILED`,
        isRead: false,
      };
    }

    case 'ORDER_RETURNING':
      return {
        userId: input.userId,
        category: 'ORDER',
        title: `Đơn hàng #${displayCode} đang chuyển hoàn`,
        content: `Kiện hàng #${displayCode} giao không thành công và đang được chuyển hoàn về cửa hàng. Nếu bạn đã thanh toán trước, sàn sẽ hoàn tiền sau khi thẩm định nguyên nhân giao thất bại.`,
        actionType: 'VIEW_ORDER',
        actionLink,
        referenceId: input.referenceId ?? `${displayCode}:RETURNING`,
        isRead: false,
      };

    case 'ORDER_DISPUTE_RETURN_REQUIRED': {
      const deadline = input.dueAt ? ` trước ${formatNotificationDeadline(input.dueAt)}` : '';
      return {
        userId: input.userId,
        category: 'ORDER',
        title: `Khiếu nại đơn #${displayCode} được duyệt, vui lòng trả hàng`,
        content: `Vui lòng giao kiện hàng #${displayCode} cho bưu tá${deadline}. Quá hạn, khiếu nại sẽ bị huỷ. Tiền được hoàn sau khi cửa hàng nhận lại hàng.`,
        actionType: 'VIEW_ORDER',
        actionLink,
        referenceId: input.referenceId ?? `${displayCode}:DISPUTE_RETURN_REQUIRED`,
        isRead: false,
      };
    }

    case 'ORDER_DISPUTE_REJECTED': {
      const reasonText = input.reason ? ` Lý do: ${input.reason}` : '';
      return {
        userId: input.userId,
        category: 'ORDER',
        title: `Yêu cầu trả hàng / hoàn tiền đơn #${displayCode} không được chấp nhận`,
        content: `Yêu cầu trả hàng / hoàn tiền cho kiện hàng #${displayCode} đã bị từ chối.${reasonText}`,
        actionType: 'VIEW_ORDER',
        actionLink,
        referenceId: input.referenceId ?? `${displayCode}:DISPUTE_REJECTED`,
        isRead: false,
      };
    }

    case 'ORDER_REFUNDED': {
      const amountLabel =
        typeof input.refundAmountMinor === 'number' && input.refundAmountMinor > 0
          ? ` ${formatNotificationVnd(input.refundAmountMinor)}`
          : '';
      const isVoucher = Boolean(input.voucherCode);
      const voucherCodeText = input.voucherCode ?? '';
      return {
        userId: input.userId,
        category: 'ORDER',
        title: `Hoàn tiền thành công đơn #${displayCode}`,
        content: isVoucher
          ? `Yêu cầu hoàn tiền${amountLabel} cho đơn hàng #${displayCode} đã được cộng vào Kho Voucher của bạn (Mã: ${voucherCodeText}).`
          : `Yêu cầu hoàn tiền${amountLabel} cho đơn hàng #${displayCode} đã được xử lý thành công.`,
        actionType: isVoucher ? 'USE_VOUCHER' : 'VIEW_ORDER',
        actionLink: isVoucher ? '/profile/vouchers' : actionLink,
        referenceId: input.referenceId ?? `${displayCode}:REFUNDED`,
        isRead: false,
      };
    }
  }
}

export async function insertOrderLifecycleNotification(
  tx: Tx,
  input: BuildOrderNotificationInput,
): Promise<void> {
  if (typeof (tx as Partial<Tx>).insert !== 'function') {
    return;
  }
  const payload = buildOrderLifecycleNotification(input);
  await tx.insert(schema.userNotifications).values(payload);
}
