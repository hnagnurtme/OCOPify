import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { OrderTrackingPage } from '@/features/checkout';
import type { OrderDetailResponse } from '@/features/checkout/types';
import { ToastProvider } from '@/shared/ui';

let mockOrderDetail: OrderDetailResponse | null = null;
let mockIsLoading = false;
let mockIsError = false;

vi.mock('@/features/checkout/api', () => ({
  useOrderDetail: () => ({
    data: mockOrderDetail,
    isLoading: mockIsLoading,
    isError: mockIsError,
    refetch: vi.fn(),
  }),
  useVerifyPayment: () => ({ mutate: vi.fn(), isPending: false }),
  useVerifyVnpayReturn: () => ({ mutate: vi.fn(), isPending: false }),
  useSwitchPaymentMethod: () => ({ mutate: vi.fn(), isPending: false }),
  useDevConfirmPayment: () => ({ mutate: vi.fn(), isPending: false }),
  useConfirmDelivery: () => ({ mutate: vi.fn(), isPending: false }),
  useOrderStatement: () => ({
    data: {
      orderCode: 'OCOP-82746',
      orderStatus: 'PAID',
      grandTotalMinor: 1574000,
      ledgerIntegrityVerified: true,
      totalLedgerEntries: 1,
      ledgerEntries: [],
      stateTimeline: [],
    },
    isLoading: false,
    isError: false,
  }),
}));

const sampleOrder: OrderDetailResponse = {
  id: 'order-1',
  orderCode: 'OCOP-82746',
  numericOrderCode: 82746,
  status: 'PENDING_PAYMENT',
  selectedPaymentMethod: 'VIETQR',
  merchandiseSubtotalMinor: 1500000,
  shippingTotalMinor: 74000,
  vendorDiscountTotalMinor: 0,
  platformDiscountTotalMinor: 0,
  shippingDiscountTotalMinor: 0,
  totalDiscountMinor: 0,
  grandTotalMinor: 1574000,
  currency: 'VND',
  appliedPlatformVoucherCodeSnapshot: null,
  deliveryAddressSnapshot: {
    addressId: 'addr-1',
    recipientName: 'Nguyễn Văn An',
    recipientPhone: '0912345678',
    addressLine: '123 Đường Nông Nghiệp Xanh',
    wardCode: '001',
    wardName: 'Phường 1',
    districtName: 'Quận 1',
    provinceCode: '79',
    provinceName: 'TP Hồ Chí Minh',
    fullAddressText: '123 Đường Nông Nghiệp Xanh, Phường 1, Quận 1, TP Hồ Chí Minh',
  },
  buyerNote: null,
  expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
  paidAt: null,
  cancelledAt: null,
  cancelReason: null,
  completedAt: null,
  createdAt: new Date().toISOString(),
  activePayment: {
    id: 'pay-1',
    numericPaymentCode: 82746,
    method: 'VIETQR',
    provider: 'PAYOS',
    amountMinor: 1574000,
    currency: 'VND',
    status: 'PENDING',
    providerTxnId: 'txn-1',
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    paidAt: null,
    nextAction: {
      type: 'QR_CODE',
      qrPayload: 'mock-payload',
      qrImageUrl: 'https://img.vietqr.io/image/970422-1234567890-compact.png',
      bankName: 'MBBank',
      accountNumber: '1234567890',
      accountHolderName: 'CONG TY CP OCOPIFY VIET NAM',
      transferContent: 'OCOP 82746',
      amountMinor: 1574000,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      checkoutUrl: null,
    },
    statementCounterparty: null,
  },
  subOrders: [
    {
      id: 'sub-order-1',
      subOrderCode: 'SUB-82746-1',
      vendorId: 'vendor-1',
      vendorName: 'HTX Nông Nghiệp Dược Liệu Trà Bồng',
      vendorSlug: 'htx-tra-bong',
      packageIndex: 1,
      status: 'PENDING_PAYMENT',
      escrowStatus: 'HOLDING',
      rawSubtotalMinor: 1500000,
      vendorVoucherCodeSnapshot: null,
      vendorDiscountMinor: 0,
      subOrderValueMinor: 1500000,
      platformDiscountAllocatedMinor: 0,
      shippingFeeMinor: 74000,
      shippingDiscountAllocatedMinor: 0,
      payableMinor: 1574000,
      commissionRateBps: 1000,
      commissionAmountMinor: 150000,
      vendorNetEarningMinor: 1350000,
      totalWeightGrams: 2000,
      confirmByAt: null,
      deliveredAt: null,
      completedAt: null,
      items: [
        {
          id: 'item-1',
          productId: 'prod-1',
          variantId: 'var-1',
          productNameSnapshot: 'Quế Trà Bồng Đặc Biệt',
          productSlugSnapshot: 'que-tra-bong',
          variantNameSnapshot: 'Hộp 500g',
          skuSnapshot: 'QTB-500',
          unitLabelSnapshot: 'Hộp',
          thumbnailUrlSnapshot: null,
          ocopStarRatingSnapshot: 4,
          ocopCertificateNoSnapshot: 'CERT-001',
          weightGramsSnapshot: 500,
          unitPriceMinor: 500000,
          originalUnitPriceMinor: 500000,
          isFlashSaleApplied: false,
          quantity: 3,
          lineTotalMinor: 1500000,
        },
      ],
    },
  ],
  stateHistory: [],
};

function renderPage(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <MemoryRouter initialEntries={['/orders/OCOP-82746']}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <Routes>
            <Route path="/orders/:orderCode" element={ui} />
          </Routes>
        </ToastProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('OrderTrackingPage (Figma 196:12169)', () => {
  beforeEach(() => {
    mockOrderDetail = sampleOrder;
    mockIsLoading = false;
    mockIsError = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('renders loading spinner when fetching order details', () => {
    mockIsLoading = true;
    renderPage(<OrderTrackingPage />);

    expect(screen.getByTestId('order-tracking-loading')).toBeInTheDocument();
  });

  it('renders error state when order is not found or fails to load', () => {
    mockOrderDetail = null;
    mockIsError = true;
    renderPage(<OrderTrackingPage />);

    expect(screen.getByTestId('order-tracking-error')).toBeInTheDocument();
    expect(screen.getByText('Không tìm thấy đơn hàng')).toBeInTheDocument();
  });

  it('renders complete order tracking layout with 15-min banner, sub-orders, escrow card, and payment info', () => {
    renderPage(<OrderTrackingPage />);

    expect(screen.getByTestId('order-tracking-page')).toBeInTheDocument();
    expect(screen.getByText('Chi tiết đơn hàng #OCOP-82746')).toBeInTheDocument();
    expect(screen.getByTestId('order-status-badge')).toHaveTextContent(
      'CHỜ THANH TOÁN (GIỮ KHO 15P)',
    );
    expect(screen.getByTestId('countdown-active-banner')).toBeInTheDocument();

    // Check SubOrder package
    expect(screen.getByText('Lộ trình tách đơn theo cửa hàng (1 cửa hàng)')).toBeInTheDocument();
    expect(screen.getByTestId('sub-order-package-SUB-82746-1')).toBeInTheDocument();

    // Check Escrow card
    expect(screen.getByTestId('escrow-protection-card')).toBeInTheDocument();

    // Check Recipient
    expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByText('0912345678')).toBeInTheDocument();
    expect(
      screen.getByText('123 Đường Nông Nghiệp Xanh, Phường 1, Quận 1, TP Hồ Chí Minh'),
    ).toBeInTheDocument();
  });

  it('opens VietQR payment modal when clicking "Thanh toán VietQR ngay" button', () => {
    renderPage(<OrderTrackingPage />);

    const openQrBtn = screen.getByTestId('open-qr-modal-btn');
    fireEvent.click(openQrBtn);

    expect(screen.getByTestId('vietqr-modal-overlay')).toBeInTheDocument();
    expect(screen.getByText('Thanh toán đơn hàng qua VietQR')).toBeInTheDocument();
  });

  it('opens SHA-256 Ledger Statement modal when clicking "Xem Sao kê Sổ cái" button', () => {
    renderPage(<OrderTrackingPage />);

    const openStatementBtn = screen.getByTestId('open-statement-modal-btn');
    fireEvent.click(openStatementBtn);

    expect(screen.getByTestId('ledger-statement-modal-overlay')).toBeInTheDocument();
    expect(screen.getByText('Sao kê Sổ cái Bất biến & Bằng chứng Đối soát')).toBeInTheDocument();
  });
});
