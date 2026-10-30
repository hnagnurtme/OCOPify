import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VendorVoucherModal } from '@/features/cart/components/vendor-voucher-modal';
import type { VendorVoucherItem } from '@/features/cart/types';
import { ToastProvider } from '@/shared/ui';

const mockVouchers: VendorVoucherItem[] = [
  {
    id: 'voucher-fixed-10k',
    code: 'VOUCHER10K',
    title: 'Giảm 10.000₫ cho đơn từ 50.000₫',
    description: 'Ưu đãi cửa hàng',
    discountType: 'FIXED_AMOUNT',
    discountValue: 10000,
    minOrderValueMinor: 50000,
    maxDiscountMinor: null,
    expiresAt: '2030-01-01T00:00:00Z',
    isActive: true,
  },
  {
    id: 'voucher-percent-20',
    code: 'VOUCHER20PCT',
    title: 'Giảm 20% tối đa 35.000₫ cho đơn từ 100.000₫',
    description: 'Ưu đãi đặc biệt',
    discountType: 'PERCENTAGE',
    discountValue: 20,
    minOrderValueMinor: 100000,
    maxDiscountMinor: 35000,
    expiresAt: '2030-01-01T00:00:00Z',
    isActive: true,
  },
  {
    id: 'voucher-ineligible',
    code: 'VOUCHER500K',
    title: 'Giảm 50.000₫ cho đơn từ 500.000₫',
    description: 'Đơn lớn',
    discountType: 'FIXED_AMOUNT',
    discountValue: 50000,
    minOrderValueMinor: 500000,
    maxDiscountMinor: null,
    expiresAt: '2030-01-01T00:00:00Z',
    isActive: true,
  },
];

vi.mock('@/features/cart/api/use-vendor-vouchers', () => ({
  useVendorVouchers: () => ({
    data: mockVouchers,
    isLoading: false,
  }),
}));

vi.mock('@/features/cart/api/use-apply-vendor-voucher', () => ({
  useApplyVendorVoucher: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
}));

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
}

describe('VendorVoucherModal - Best Choice Badge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('gắn nhãn "Lựa chọn tốt nhất" cho voucher mang lại mức giảm cao nhất cho giỏ hàng', () => {
    // Với giỏ hàng có subtotal = 150.000₫:
    // - voucher-fixed-10k: giảm 10.000₫
    // - voucher-percent-20: 20% của 150.000₫ = 30.000₫ (tốt nhất)
    // - voucher-ineligible: chưa đủ điều kiện (cần 500.000₫)
    renderWithProviders(
      <VendorVoucherModal
        isOpen={true}
        onClose={vi.fn()}
        vendorId="vendor-1"
        vendorName="HTX Nông Sản Sạch"
        rawSubtotalMinor={150000}
      />,
    );

    // Voucher 20% mang lại lợi ích 30.000₫ > 10.000₫ nên phải có badge Lựa chọn tốt nhất
    const bestBadge = screen.getByTestId('vendor-voucher-best-choice-badge-VOUCHER20PCT');
    expect(bestBadge).toBeInTheDocument();
    expect(bestBadge.textContent).toMatch(/Lựa chọn tốt nhất/i);

    // Voucher 10k không có badge này
    expect(
      screen.queryByTestId('vendor-voucher-best-choice-badge-VOUCHER10K'),
    ).not.toBeInTheDocument();

    // Voucher 500k chưa đủ điều kiện cũng không có badge
    expect(
      screen.queryByTestId('vendor-voucher-best-choice-badge-VOUCHER500K'),
    ).not.toBeInTheDocument();
  });

  it('không gắn nhãn "Lựa chọn tốt nhất" nếu không có voucher nào đủ điều kiện', () => {
    // Subtotal = 30.000₫ (thấp hơn đơn tối thiểu 50k của tất cả voucher)
    renderWithProviders(
      <VendorVoucherModal
        isOpen={true}
        onClose={vi.fn()}
        vendorId="vendor-1"
        vendorName="HTX Nông Sản Sạch"
        rawSubtotalMinor={30000}
      />,
    );

    expect(
      screen.queryByTestId('vendor-voucher-best-choice-badge-VOUCHER10K'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('vendor-voucher-best-choice-badge-VOUCHER20PCT'),
    ).not.toBeInTheDocument();
  });
});
