import { describe, expect, it } from 'vitest';

import { orderStatusBadge, packagePaymentLabel } from '@/features/checkout/order-status';

const holding = { escrowStatus: 'HOLDING' } as const;

describe('orderStatusBadge', () => {
  it('shows a refunded order as refunded, not as waiting for payment', () => {
    expect(
      orderStatusBadge('REFUNDED', [{ status: 'COMPLETED', escrowStatus: 'REFUNDED' }]).label,
    ).toBe('ĐÃ HOÀN TIỀN');
  });

  it('follows the packages while the master order is still PROCESSING', () => {
    const label = (...subOrders: Parameters<typeof orderStatusBadge>[1]) =>
      orderStatusBadge('PROCESSING', subOrders).label;

    expect(label({ status: 'PACKING', ...holding })).toBe('CỬA HÀNG ĐANG XỬ LÝ & ĐÓNG GÓI');
    expect(label({ status: 'SHIPPING', ...holding })).toBe('ĐANG GIAO HÀNG');
    expect(label({ status: 'DELIVERED', ...holding })).toBe('ĐÃ GIAO HÀNG');
    expect(label({ status: 'DISPUTED', escrowStatus: 'FROZEN' })).toBe('ĐANG KHIẾU NẠI');
    expect(label({ status: 'DELIVERED', ...holding }, { status: 'PACKING', ...holding })).toBe(
      'CỬA HÀNG ĐANG XỬ LÝ & ĐÓNG GÓI',
    );
    expect(label({ status: 'DELIVERED', ...holding }, { status: 'CANCELLED', ...holding })).toBe(
      'ĐÃ GIAO HÀNG',
    );
  });

  it('keeps "paid" for a prepaid order the shop has not handed over', () => {
    expect(orderStatusBadge('PAID', [{ status: 'CONFIRMED', ...holding }]).label).toBe(
      'ĐÃ THANH TOÁN',
    );
  });
});

describe('packagePaymentLabel', () => {
  it('does not call an unpaid package paid', () => {
    expect(packagePaymentLabel({ status: 'PENDING_PAYMENT', ...holding }, 'VNPAY')).toBe(
      'Chờ thanh toán',
    );
    expect(packagePaymentLabel({ status: 'SHIPPING', ...holding }, 'COD')).toBe(
      'Thanh toán khi nhận hàng',
    );
  });

  it('calls COD paid once delivered, and prepaid paid from the start', () => {
    expect(packagePaymentLabel({ status: 'DELIVERED', ...holding }, 'COD')).toBe(
      'Đã thanh toán an toàn',
    );
    expect(packagePaymentLabel({ status: 'PACKING', ...holding }, 'VNPAY')).toBe(
      'Đã thanh toán an toàn',
    );
  });

  it('shows the refund', () => {
    expect(packagePaymentLabel({ status: 'COMPLETED', escrowStatus: 'REFUNDED' }, 'COD')).toBe(
      'Đã hoàn tiền',
    );
  });
});
