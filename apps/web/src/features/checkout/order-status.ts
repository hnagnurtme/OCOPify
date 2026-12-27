import type { OrderDetailResponse, SubOrderPackage } from '@/features/checkout/types';

export type OrderBadgeTone = 'primary' | 'info' | 'neutral' | 'warning' | 'destructive';

export interface OrderStatusBadge {
  label: string;
  tone: OrderBadgeTone;
}

type PackageState = Pick<SubOrderPackage, 'status' | 'escrowStatus'>;

const ON_THE_WAY: readonly SubOrderPackage['status'][] = ['SHIPPING', 'DELIVERED', 'COMPLETED'];
const ARRIVED: readonly SubOrderPackage['status'][] = ['DELIVERED', 'COMPLETED'];

/**
 * The master order stays `PROCESSING` (or `PAID`) until every package is
 * completed, so shipping, delivery and complaints show only on the packages.
 */
function progressBadge(
  subOrders: readonly PackageState[],
  fallback: OrderStatusBadge,
): OrderStatusBadge {
  const active = subOrders.filter((s) => s.status !== 'CANCELLED' && s.status !== 'RETURNED');
  if (active.some((s) => s.status === 'DISPUTED' || s.escrowStatus === 'FROZEN')) {
    return { label: 'ĐANG KHIẾU NẠI', tone: 'warning' };
  }
  if (active.length === 0) return fallback;
  if (active.every((s) => ARRIVED.includes(s.status))) {
    return { label: 'ĐÃ GIAO HÀNG', tone: 'primary' };
  }
  if (active.every((s) => ON_THE_WAY.includes(s.status))) {
    return { label: 'ĐANG GIAO HÀNG', tone: 'info' };
  }
  return fallback;
}

/** The badge next to the order code on the tracking page. */
export function orderStatusBadge(
  status: OrderDetailResponse['status'],
  subOrders: readonly PackageState[],
): OrderStatusBadge {
  switch (status) {
    case 'PENDING_PAYMENT':
      return { label: 'CHỜ THANH TOÁN (GIỮ KHO 15P)', tone: 'warning' };
    case 'PAID':
      return progressBadge(subOrders, { label: 'ĐÃ THANH TOÁN', tone: 'primary' });
    case 'PROCESSING':
      return progressBadge(subOrders, { label: 'CỬA HÀNG ĐANG XỬ LÝ & ĐÓNG GÓI', tone: 'info' });
    case 'PARTIALLY_COMPLETED':
      return { label: 'GIAO THÀNH CÔNG MỘT PHẦN', tone: 'info' };
    case 'COMPLETED':
      return { label: 'HOÀN TẤT ĐƠN HÀNG', tone: 'neutral' };
    case 'CANCELLED':
      return { label: 'ĐÃ HỦY ĐƠN HÀNG', tone: 'destructive' };
    case 'REFUNDED':
      return { label: 'ĐÃ HOÀN TIỀN', tone: 'neutral' };
  }
}

/** The payment chip on one package. COD is paid only once the courier hands it over. */
export function packagePaymentLabel(pkg: PackageState, paymentMethod: string | undefined): string {
  if (pkg.escrowStatus === 'REFUNDED') return 'Đã hoàn tiền';
  if (pkg.escrowStatus === 'RELEASED') return 'Đã hoàn tất thanh toán';
  switch (pkg.status) {
    case 'PENDING_PAYMENT':
      return 'Chờ thanh toán';
    case 'CANCELLED':
      return 'Đã hủy';
    case 'RETURNED':
      return 'Đã hoàn hàng';
    case 'AWAITING_CONFIRMATION':
    case 'CONFIRMED':
    case 'PACKING':
    case 'SHIPPING':
      return paymentMethod === 'COD' ? 'Thanh toán khi nhận hàng' : 'Đã thanh toán an toàn';
    case 'DELIVERED':
    case 'COMPLETED':
    case 'DISPUTED':
      return 'Đã thanh toán an toàn';
  }
}
