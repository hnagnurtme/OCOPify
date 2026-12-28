import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { toOrderDetail } from '@/features/vendor-orders/normalize';
import { VendorOrderDetailPage } from '@/features/vendor-orders/pages/vendor-order-detail-page';
import { ToastProvider } from '@/shared/ui';

const idle = { isPending: false, mutate: vi.fn() };

vi.mock('@/features/vendor-orders/api/use-vendor-orders', () => ({
  useConfirmVendorOrder: () => idle,
  usePackVendorOrder: () => idle,
  useHandOverVendorOrder: () => idle,
  useReviewVendorOrderCancellation: () => idle,
  useReceiveVendorOrderReturn: () => idle,
  useVendorOrderDetail: () => ({
    isPending: false,
    isError: false,
    data: toOrderDetail({
      subOrderCode: 'OCOP-1-P1',
      status: 'CONFIRMED',
      totalQuantity: 3,
      rawSubtotalMinor: 35000,
    }),
  }),
}));

describe('VendorOrderDetailPage', () => {
  it('shows the item count and a translated cancel button', () => {
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/vendor/orders/OCOP-1-P1']}>
          <Routes>
            <Route path="/vendor/orders/:subOrderCode" element={<VendorOrderDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );

    expect(screen.getByText('Tiền hàng (3 sản phẩm)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Huỷ đơn' })).toBeInTheDocument();
  });
});
