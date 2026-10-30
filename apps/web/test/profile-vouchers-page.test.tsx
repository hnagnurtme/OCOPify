import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProfileVouchersPage } from '@/features/profile/pages/profile-vouchers-page';
import type { PaginationMeta, UserVoucherItem } from '@/features/profile/types';
import { ToastProvider } from '@/shared/ui';

let mockVouchersData: UserVoucherItem[] | { items: UserVoucherItem[]; meta: PaginationMeta } = [];
let mockIsLoading = false;

vi.mock('@/features/profile/api', () => ({
  USER_VOUCHERS_QUERY_KEY: ['user-vouchers'],
  useUserVouchers: () => ({
    data: mockVouchersData,
    isLoading: mockIsLoading,
  }),
}));

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('ProfileVouchersPage - Pagination & Render', () => {
  beforeEach(() => {
    mockVouchersData = [];
    mockIsLoading = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('hiển thị danh sách voucher kèm huy hiệu Bồi hoàn 100% cho mã RFD-', () => {
    mockVouchersData = [
      {
        id: 'v-1',
        code: 'RFD-ABCD-113001',
        title: 'Voucher hoàn tiền 106.000₫',
        description: 'Voucher bồi hoàn 100% cho đơn hàng',
        voucherType: 'PLATFORM',
        vendorName: null,
        vendorSlug: null,
        discountType: 'FIXED_AMOUNT',
        discountValue: 106000,
        minOrderValueMinor: 0,
        maxDiscountMinor: 106000,
        expiresAt: new Date(Date.now() + 86400000 * 90).toISOString(),
        isExpiringSoon: false,
        badgeLabel: null,
      },
    ];

    renderWithProviders(<ProfileVouchersPage />);

    expect(screen.getByText('Voucher hoàn tiền 106.000₫')).toBeInTheDocument();
    expect(screen.getByText('RFD-ABCD-113001')).toBeInTheDocument();
    expect(screen.getByText('Bồi hoàn 100%')).toBeInTheDocument();
  });

  it('khi có nhiều hơn 1 trang: hiển thị thanh phân trang cho Kho Voucher', () => {
    mockVouchersData = {
      items: [
        {
          id: 'v-1',
          code: 'RFD-ABCD-113001',
          title: 'Voucher hoàn tiền 106.000₫',
          description: 'Voucher bồi hoàn 100% cho đơn hàng',
          voucherType: 'PLATFORM',
          vendorName: null,
          vendorSlug: null,
          discountType: 'FIXED_AMOUNT',
          discountValue: 106000,
          minOrderValueMinor: 0,
          maxDiscountMinor: 106000,
          expiresAt: new Date(Date.now() + 86400000 * 90).toISOString(),
          isExpiringSoon: false,
          badgeLabel: null,
        },
      ],
      meta: {
        page: 1,
        limit: 6,
        total: 12,
        totalPages: 2,
      },
    };

    renderWithProviders(<ProfileVouchersPage />);

    expect(screen.getByText(/1–6 trên tổng số 12 ưu đãi/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /trang trước/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /trang sau/i })).toBeInTheDocument();
  });

  it('khi chỉ có 1 trang: không hiển thị thanh phân trang', () => {
    mockVouchersData = {
      items: [
        {
          id: 'v-1',
          code: 'OCOP-10K',
          title: 'Giảm 10K',
          description: 'Giảm 10K toàn sàn',
          voucherType: 'PLATFORM',
          vendorName: null,
          vendorSlug: null,
          discountType: 'FIXED_AMOUNT',
          discountValue: 10000,
          minOrderValueMinor: 50000,
          maxDiscountMinor: 10000,
          expiresAt: new Date(Date.now() + 86400000 * 90).toISOString(),
          isExpiringSoon: false,
          badgeLabel: 'Số lượng có hạn',
        },
      ],
      meta: {
        page: 1,
        limit: 6,
        total: 1,
        totalPages: 1,
      },
    };

    renderWithProviders(<ProfileVouchersPage />);

    expect(screen.queryByText(/trên tổng số/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /trang trước/i })).not.toBeInTheDocument();
  });
});
