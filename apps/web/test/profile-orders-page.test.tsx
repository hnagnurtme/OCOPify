import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProfileOrdersPage } from '@/features/profile/pages/profile-orders-page';
import type { PaginationMeta, UserOrderItem } from '@/features/profile/types';
import { ToastProvider } from '@/shared/ui';

let mockOrdersData: UserOrderItem[] | { items: UserOrderItem[]; meta: PaginationMeta } = [];
let mockIsLoading = false;
const mockConfirmDeliveryMutate = vi.fn();
const mockCancelOrderMutate = vi.fn();
const mockCreateReviewMutate = vi.fn();

vi.mock('@/features/checkout/api', () => ({
  useConfirmDelivery: () => ({
    mutate: mockConfirmDeliveryMutate,
    isPending: false,
  }),
}));

vi.mock('@/features/checkout/api/use-cancel-order', () => ({
  useCancelOrder: () => ({
    mutate: mockCancelOrderMutate,
    isPending: false,
  }),
}));

vi.mock('@/features/profile/api/use-create-product-review', () => ({
  useCreateProductReview: () => ({
    mutate: mockCreateReviewMutate,
    isPending: false,
  }),
  useUploadReviewMedia: () => ({
    mutateAsync: vi.fn().mockResolvedValue('https://pub-r2.ocopify.vn/reviews/test.jpg'),
    isPending: false,
  }),
}));

vi.mock('@/features/profile/api', () => ({
  USER_ORDERS_QUERY_KEY: ['user-orders'],
  useUserOrders: () => ({
    data: mockOrdersData,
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

describe('ProfileOrdersPage - Granular Status & Action Buttons', () => {
  beforeEach(() => {
    mockOrdersData = [];
    mockIsLoading = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('khi đơn hàng đang được chuẩn bị (PROCESSING): hiển thị nhãn ĐANG CHUẨN BỊ HÀNG và nút Xem chi tiết (KHÔNG hiện Đã Nhận Được Hàng)', () => {
    mockOrdersData = [
      {
        id: 'ord-1',
        orderCode: 'OCOP-20261023-258117',
        vendorId: 'vendor-1',
        vendorName: 'HTX Quế Trà Bồng',
        vendorSlug: 'htx-que-tra-bong',
        shippingCarrier: 'GIAO HÀNG TIẾT KIỆM',
        status: 'PROCESSING',
        statusLabel: 'ĐANG CHUẨN BỊ HÀNG',
        items: [
          {
            id: 'item-1',
            name: 'Quế Vỏ Trà Bồng Loại 1',
            variantName: 'Gói 500g',
            thumbnailUrl: '/media/que.png',
            quantity: 1,
            priceMinor: 250000,
          },
        ],
        totalPayableMinor: 250000,
        createdAt: new Date().toISOString(),
      },
    ];

    renderWithProviders(<ProfileOrdersPage />);

    expect(screen.getByText('ĐANG CHUẨN BỊ HÀNG')).toBeInTheDocument();
    expect(screen.getByText('GIAO HÀNG TIẾT KIỆM')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /xem chi tiết/i })).toBeInTheDocument();
    expect(screen.queryByText(/đã nhận được hàng/i)).not.toBeInTheDocument();
  });

  it('khi đơn hàng đang luân chuyển (SHIPPING): hiển thị nút Xem chi tiết (KHÔNG hiện Đã Nhận Được Hàng)', () => {
    mockOrdersData = [
      {
        id: 'ord-2',
        orderCode: 'OCOP-20261023-258118',
        vendorId: 'vendor-1',
        vendorName: 'HTX Quế Trà Bồng',
        vendorSlug: 'htx-que-tra-bong',
        shippingCarrier: 'OCOPIFY BƯU CHÍNH',
        status: 'SHIPPING',
        statusLabel: 'ĐANG VẬN CHUYỂN',
        items: [
          {
            id: 'item-1',
            name: 'Quế Vỏ Trà Bồng Loại 1',
            variantName: 'Gói 500g',
            thumbnailUrl: '/media/que.png',
            quantity: 1,
            priceMinor: 250000,
          },
        ],
        totalPayableMinor: 250000,
        createdAt: new Date().toISOString(),
      },
    ];

    renderWithProviders(<ProfileOrdersPage />);

    expect(screen.getByText('ĐANG VẬN CHUYỂN')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /xem chi tiết/i })).toBeInTheDocument();
    expect(screen.queryByText(/đã nhận được hàng/i)).not.toBeInTheDocument();
  });

  it('khi shipper đang đi phát hàng (DELIVERING): hiển thị nút Xem chi tiết (KHÔNG hiện Đã Nhận Được Hàng)', () => {
    mockOrdersData = [
      {
        id: 'ord-3',
        orderCode: 'OCOP-20261023-258119',
        vendorId: 'vendor-1',
        vendorName: 'HTX Quế Trà Bồng',
        vendorSlug: 'htx-que-tra-bong',
        shippingCarrier: 'OCOPIFY BƯU CHÍNH',
        status: 'DELIVERING',
        statusLabel: 'ĐANG GIAO HÀNG',
        items: [
          {
            id: 'item-1',
            name: 'Quế Vỏ Trà Bồng Loại 1',
            variantName: 'Gói 500g',
            thumbnailUrl: '/media/que.png',
            quantity: 1,
            priceMinor: 250000,
          },
        ],
        totalPayableMinor: 250000,
        createdAt: new Date().toISOString(),
      },
    ];

    renderWithProviders(<ProfileOrdersPage />);

    expect(screen.getByText('ĐANG GIAO HÀNG')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /xem chi tiết/i })).toBeInTheDocument();
    expect(screen.queryByText(/đã nhận được hàng/i)).not.toBeInTheDocument();
  });

  it('khi shipper đã giao hàng xong (DELIVERED): hiển thị nút Đã Nhận Được Hàng, bấm mở popup xác nhận chuẩn Shopee', () => {
    mockOrdersData = [
      {
        id: 'ord-4',
        orderCode: 'OCOP-20261023-258120',
        subOrderId: 'sub-4',
        vendorId: 'vendor-1',
        vendorName: 'HTX Quế Trà Bồng',
        vendorSlug: 'htx-que-tra-bong',
        shippingCarrier: 'GIAO HÀNG TIẾT KIỆM',
        status: 'DELIVERED',
        statusLabel: 'ĐÃ GIAO HÀNG',
        items: [
          {
            id: 'item-1',
            name: 'Quế Vỏ Trà Bồng Loại 1',
            variantName: 'Gói 500g',
            thumbnailUrl: '/media/que.png',
            quantity: 1,
            priceMinor: 250000,
          },
        ],
        totalPayableMinor: 250000,
        createdAt: new Date().toISOString(),
      },
    ];

    renderWithProviders(<ProfileOrdersPage />);

    expect(screen.getByText('ĐÃ GIAO HÀNG')).toBeInTheDocument();
    const receiveBtn = screen.getByRole('button', { name: /đã nhận được hàng/i });
    expect(receiveBtn).toBeInTheDocument();

    // Bấm vào nút "Đã Nhận Được Hàng" -> Mở modal xác nhận
    fireEvent.click(receiveBtn);

    expect(screen.getByTestId('confirm-received-modal-overlay')).toBeInTheDocument();
    expect(screen.getByText(/Bạn xác nhận đã nhận được đầy đủ hàng từ/i)).toBeInTheDocument();

    // Bấm nút "Xác nhận" trong modal
    const confirmSubmitBtn = screen.getByTestId('submit-confirm-received-btn');
    fireEvent.click(confirmSubmitBtn);

    expect(mockConfirmDeliveryMutate).toHaveBeenCalledWith(
      'sub-4',
      expect.objectContaining({
        onSuccess: expect.any(Function) as unknown,
      }),
    );
  });

  it('khi đơn hàng chờ thanh toán (PENDING_PAYMENT): hiển thị nút Thanh toán ngay', () => {
    mockOrdersData = [
      {
        id: 'ord-5',
        orderCode: 'OCOP-20261023-258121',
        vendorId: 'vendor-1',
        vendorName: 'HTX Quế Trà Bồng',
        vendorSlug: 'htx-que-tra-bong',
        shippingCarrier: 'OCOPIFY BƯU CHÍNH',
        status: 'PENDING_PAYMENT',
        statusLabel: 'CHỜ THANH TOÁN',
        items: [
          {
            id: 'item-1',
            name: 'Quế Vỏ Trà Bồng Loại 1',
            variantName: 'Gói 500g',
            thumbnailUrl: '/media/que.png',
            quantity: 1,
            priceMinor: 250000,
          },
        ],
        totalPayableMinor: 250000,
        createdAt: new Date().toISOString(),
      },
    ];

    renderWithProviders(<ProfileOrdersPage />);

    expect(screen.getByText('CHỜ THANH TOÁN')).toBeInTheDocument();
    const payBtn = screen.getByRole('link', { name: /thanh toán ngay/i });
    expect(payBtn).toBeInTheDocument();
    expect(payBtn).toHaveAttribute('href', '/orders/OCOP-20261023-258121');
  });

  it('khi đơn hàng ở trạng thái CHỜ CỬA HÀNG XÁC NHẬN: hiển thị nút Hủy đơn hàng và bấm mở modal chọn lý do', () => {
    mockOrdersData = [
      {
        id: 'ord-6',
        orderCode: 'OCOP-20261023-999111',
        vendorId: 'vendor-1',
        vendorName: 'HTX Quế Trà Bồng',
        vendorSlug: 'htx-que-tra-bong',
        shippingCarrier: 'OCOPIFY BƯU CHÍNH',
        status: 'PROCESSING',
        statusLabel: 'CHỜ CỬA HÀNG XÁC NHẬN',
        items: [
          {
            id: 'item-1',
            name: 'Quế Vỏ Trà Bồng Loại 1',
            variantName: 'Gói 500g',
            thumbnailUrl: '/media/que.png',
            quantity: 1,
            priceMinor: 250000,
          },
        ],
        totalPayableMinor: 250000,
        createdAt: new Date().toISOString(),
      },
    ];

    renderWithProviders(<ProfileOrdersPage />);

    const cancelBtn = screen.getByRole('button', { name: /hủy đơn hàng/i });
    expect(cancelBtn).toBeInTheDocument();

    fireEvent.click(cancelBtn);

    // Modal hiển thị
    expect(screen.getByTestId('cancel-order-modal-overlay')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng chọn lý do hủy đơn:')).toBeInTheDocument();

    const submitBtn = screen.getByTestId('submit-cancel-order-btn');
    fireEvent.click(submitBtn);

    expect(mockCancelOrderMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        orderCode: 'OCOP-20261023-999111',
      }),
      expect.any(Object),
    );
  });

  it('khi đơn hàng ở trạng thái ĐANG CHUẨN BỊ HÀNG: hiển thị nút Yêu cầu hủy', () => {
    mockOrdersData = [
      {
        id: 'ord-7',
        orderCode: 'OCOP-20261023-999222',
        vendorId: 'vendor-1',
        vendorName: 'HTX Quế Trà Bồng',
        vendorSlug: 'htx-que-tra-bong',
        shippingCarrier: 'OCOPIFY BƯU CHÍNH',
        status: 'PROCESSING',
        statusLabel: 'ĐANG CHUẨN BỊ HÀNG',
        items: [
          {
            id: 'item-1',
            name: 'Quế Vỏ Trà Bồng Loại 1',
            variantName: 'Gói 500g',
            thumbnailUrl: '/media/que.png',
            quantity: 1,
            priceMinor: 250000,
          },
        ],
        totalPayableMinor: 250000,
        createdAt: new Date().toISOString(),
      },
    ];

    renderWithProviders(<ProfileOrdersPage />);

    const requestCancelBtn = screen.getByRole('button', { name: /yêu cầu hủy/i });
    expect(requestCancelBtn).toBeInTheDocument();
  });

  it('khi đơn hàng đã hoàn tất (COMPLETED): hiển thị nút Đánh giá sản phẩm và bấm mở modal chấm sao', () => {
    mockOrdersData = [
      {
        id: 'ord-8',
        orderCode: 'OCOP-20261023-COMPLETED-888',
        vendorId: 'vendor-1',
        vendorName: 'HTX Quế Trà Bồng',
        vendorSlug: 'htx-que-tra-bong',
        shippingCarrier: 'OCOPIFY BƯU CHÍNH',
        status: 'COMPLETED',
        statusLabel: 'HOÀN THÀNH',
        items: [
          {
            id: 'prod-88',
            name: 'Trà Cổ Thụ Suối Giàng',
            variantName: 'Hộp 200g',
            thumbnailUrl: '/media/tra.png',
            quantity: 1,
            priceMinor: 350000,
          },
        ],
        totalPayableMinor: 350000,
        createdAt: new Date().toISOString(),
      },
    ];

    renderWithProviders(<ProfileOrdersPage />);

    expect(screen.getByText('HOÀN THÀNH')).toBeInTheDocument();
    const reviewBtn = screen.getByRole('button', { name: /đánh giá sản phẩm/i });
    expect(reviewBtn).toBeInTheDocument();

    fireEvent.click(reviewBtn);

    expect(screen.getByTestId('product-review-modal-overlay')).toBeInTheDocument();
    expect(screen.getByText('Đánh giá sản phẩm OCOP')).toBeInTheDocument();
    expect(screen.getAllByText('Trà Cổ Thụ Suối Giàng').length).toBeGreaterThanOrEqual(2);

    // Change content and submit
    const textarea = screen.getByPlaceholderText(/Hãy chia sẻ cảm nhận về hương vị/i);
    fireEvent.change(textarea, {
      target: { value: 'Trà hương vị thơm ngon tuyệt hảo, đóng gói đẹp mắt.' },
    });

    const submitBtn = screen.getByTestId('submit-product-review-btn');
    fireEvent.click(submitBtn);

    expect(mockCreateReviewMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: 'prod-88',
        orderCode: 'OCOP-20261023-COMPLETED-888',
        content: 'Trà hương vị thơm ngon tuyệt hảo, đóng gói đẹp mắt.',
      }),
      expect.any(Object),
    );
  });

  it('khi có nhiều hơn 1 trang: hiển thị thanh phân trang với tóm tắt số lượng đơn hàng', () => {
    mockOrdersData = {
      items: [
        {
          id: 'ord-1',
          orderCode: 'OCOP-20261023-1',
          vendorId: 'vendor-1',
          vendorName: 'HTX Quế Trà Bồng',
          vendorSlug: 'htx-que-tra-bong',
          shippingCarrier: 'OCOPIFY BƯU CHÍNH',
          status: 'COMPLETED',
          statusLabel: 'HOÀN THÀNH',
          items: [],
          totalPayableMinor: 100000,
          createdAt: new Date().toISOString(),
        },
      ],
      meta: {
        page: 1,
        limit: 10,
        total: 15,
        totalPages: 2,
      },
    };

    renderWithProviders(<ProfileOrdersPage />);

    expect(screen.getByText(/1–10 trên tổng số 15 đơn hàng/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /trang trước/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /trang sau/i })).toBeInTheDocument();
  });

  it('khi chỉ có 1 trang: không hiển thị thanh phân trang', () => {
    mockOrdersData = {
      items: [
        {
          id: 'ord-1',
          orderCode: 'OCOP-20261023-1',
          vendorId: 'vendor-1',
          vendorName: 'HTX Quế Trà Bồng',
          vendorSlug: 'htx-que-tra-bong',
          shippingCarrier: 'OCOPIFY BƯU CHÍNH',
          status: 'COMPLETED',
          statusLabel: 'HOÀN THÀNH',
          items: [],
          totalPayableMinor: 100000,
          createdAt: new Date().toISOString(),
        },
      ],
      meta: {
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      },
    };

    renderWithProviders(<ProfileOrdersPage />);

    expect(screen.queryByText(/trên tổng số/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /trang trước/i })).not.toBeInTheDocument();
  });
});
