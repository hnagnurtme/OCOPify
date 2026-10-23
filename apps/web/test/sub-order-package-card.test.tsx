import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SubOrderPackageCard } from '@/features/checkout';
import type { SubOrderPackage } from '@/features/checkout/types';
import { ToastProvider } from '@/shared/ui';

const mockConfirmDeliveryMutate = vi.fn();

vi.mock('@/features/checkout/api', () => ({
  useConfirmDelivery: () => ({
    mutate: mockConfirmDeliveryMutate,
    isPending: false,
  }),
}));

const mockPackageData: SubOrderPackage = {
  id: 'sub-order-1',
  subOrderCode: 'SUB-82746-1',
  vendorId: 'vendor-1',
  vendorName: 'HTX Nông Nghiệp Dược Liệu Trà Bồng',
  vendorSlug: 'htx-tra-bong',
  packageIndex: 1,
  status: 'DELIVERED',
  escrowStatus: 'HOLDING',
  rawSubtotalMinor: 520000,
  vendorVoucherCodeSnapshot: null,
  vendorDiscountMinor: 0,
  subOrderValueMinor: 520000,
  platformDiscountAllocatedMinor: 0,
  shippingFeeMinor: 30000,
  shippingDiscountAllocatedMinor: 0,
  payableMinor: 550000,
  commissionRateBps: 1000,
  commissionAmountMinor: 52000,
  vendorNetEarningMinor: 468000,
  totalWeightGrams: 1200,
  confirmByAt: null,
  deliveredAt: new Date().toISOString(),
  completedAt: null,
  items: [
    {
      id: 'item-1',
      productId: 'prod-1',
      variantId: 'var-1',
      productNameSnapshot: 'Quế Trà Bồng Đặc Biệt Thượng Hạng',
      productSlugSnapshot: 'que-tra-bong-dac-biet',
      variantNameSnapshot: 'Hộp 500g',
      skuSnapshot: 'QTB-500G',
      unitLabelSnapshot: 'Hộp',
      thumbnailUrlSnapshot: 'https://images.unsplash.com/photo-1576092768241',
      ocopStarRatingSnapshot: 4,
      ocopCertificateNoSnapshot: 'OCOP-QNG-2026-089',
      weightGramsSnapshot: 500,
      unitPriceMinor: 260000,
      originalUnitPriceMinor: 260000,
      isFlashSaleApplied: false,
      quantity: 2,
      lineTotalMinor: 520000,
    },
  ],
};

function renderCard(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>{ui}</ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('SubOrderPackageCard (Figma 196:12169)', () => {
  beforeEach(() => {
    mockConfirmDeliveryMutate.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders package header, vendor name, items, and OCOP star certificate rating', () => {
    renderCard(<SubOrderPackageCard packageData={mockPackageData} totalPackages={3} />);

    expect(screen.getByTestId('sub-order-package-SUB-82746-1')).toBeInTheDocument();
    expect(screen.getByText('Kiện 1/3')).toBeInTheDocument();
    expect(screen.getByText('HTX Nông Nghiệp Dược Liệu Trà Bồng')).toBeInTheDocument();
    expect(screen.getByText('#SUB-82746-1')).toBeInTheDocument();
    expect(screen.getByText('Quế Trà Bồng Đặc Biệt Thượng Hạng')).toBeInTheDocument();
    expect(screen.getByText(/OCOP 4 Sao/i)).toBeInTheDocument();
    expect(screen.getByText('Hộp 500g • Hộp')).toBeInTheDocument();
  });

  it('highlights the 6-stage timeline correctly based on status', () => {
    renderCard(<SubOrderPackageCard packageData={mockPackageData} totalPackages={3} />);

    // DELIVERED status maps to step 4 (Giao hàng thành công)
    const deliveredStep = screen.getByTestId('timeline-step-DELIVERED');
    expect(deliveredStep).toHaveClass('border-[#1E4D2B]');
  });

  it('shows release escrow button when DELIVERED, opens modal, and confirms release', () => {
    renderCard(<SubOrderPackageCard packageData={mockPackageData} totalPackages={3} />);

    const releaseBtn = screen.getByTestId('release-escrow-trigger-btn');
    expect(releaseBtn).toBeInTheDocument();
    expect(releaseBtn).toHaveTextContent('Đã Nhận Và Hài Lòng (Giải Ngân)');

    // Click to open modal
    fireEvent.click(releaseBtn);
    expect(screen.getByTestId('confirm-escrow-modal-overlay')).toBeInTheDocument();
    expect(screen.getByText('Xác nhận nhận hàng & Giải ngân')).toBeInTheDocument();

    // Confirm button in modal
    const submitBtn = screen.getByTestId('submit-release-escrow-btn');
    fireEvent.click(submitBtn);

    expect(mockConfirmDeliveryMutate).toHaveBeenCalledWith('sub-order-1', expect.any(Object));
  });

  it('displays escrow released badge when escrowStatus is RELEASED', () => {
    const releasedPackage: SubOrderPackage = {
      ...mockPackageData,
      status: 'COMPLETED',
      escrowStatus: 'RELEASED',
    };

    renderCard(<SubOrderPackageCard packageData={releasedPackage} totalPackages={3} />);

    expect(screen.getByTestId('escrow-released-badge')).toBeInTheDocument();
    expect(screen.getByText('Đã hoàn tất thanh toán cho cửa hàng')).toBeInTheDocument();
    expect(screen.queryByTestId('release-escrow-trigger-btn')).not.toBeInTheDocument();
  });
});
