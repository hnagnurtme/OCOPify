import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CartVendorGroupCard } from '@/features/cart/components/cart-vendor-group-card';
import type { CalculatedVendorGroup } from '@/features/cart/types';
import { ToastProvider } from '@/shared/ui';

// Mock mutations
const mockAddToCartMutate = vi.fn();
const mockToggleSelectionMutate = vi.fn();
const mockApplyVendorVoucherMutate = vi.fn();

vi.mock('@/features/cart/api/use-add-to-cart', () => ({
  useAddToCart: () => ({
    mutate: mockAddToCartMutate,
    isPending: false,
  }),
}));

vi.mock('@/features/cart/api/use-toggle-cart-selection', () => ({
  useToggleCartSelection: () => ({
    mutate: mockToggleSelectionMutate,
    isPending: false,
  }),
}));

vi.mock('@/features/cart/api/use-apply-vendor-voucher', () => ({
  useApplyVendorVoucher: () => ({
    mutate: mockApplyVendorVoucherMutate,
    isPending: false,
  }),
}));

// Mock useVendorProducts
const mockVendorProductsResult = {
  items: [
    {
      id: 'prod-bundle-1',
      slug: 'mat-ong-bac-ha-meo-vac',
      name: 'Mật Ong Bạc Hà Mèo Vạc',
      summary: 'Mật ong hoa bạc hà nguyên chất OCOP 4 sao',
      thumbnail: { url: 'https://images.unsplash.com/honey.jpg', altText: 'Mật ong' },
      origin: { provinceName: 'Hà Giang' },
      vendor: { id: 'vendor-1', slug: 'htx-che-shan-tuyet', displayName: 'HTX Chè Shan Tuyết' },
      ocopStarRating: 4,
      defaultVariantId: 'var-bundle-1',
      defaultVariantName: 'Chai 500ml',
      priceMinor: 65000,
      currencyCode: 'VND',
      soldCount: 150,
      ratingAverage: 4.9,
      ratingCount: 30,
    },
    {
      id: 'prod-bundle-2',
      slug: 'tra-co-thu-suoi-giang',
      name: 'Trà Cổ Thụ Suối Giàng',
      summary: 'Trà búp sao tay thủ công',
      thumbnail: { url: 'https://images.unsplash.com/tea.jpg', altText: 'Trà' },
      origin: { provinceName: 'Hà Giang' },
      vendor: { id: 'vendor-1', slug: 'htx-che-shan-tuyet', displayName: 'HTX Chè Shan Tuyết' },
      ocopStarRating: 5,
      defaultVariantId: 'var-bundle-2',
      defaultVariantName: 'Hộp 200g',
      priceMinor: 120000,
      currencyCode: 'VND',
      soldCount: 80,
      ratingAverage: 5.0,
      ratingCount: 12,
    },
  ],
  total: 2,
  totalPages: 1,
  page: 1,
  limit: 6,
};

vi.mock('@/features/vendors/api/use-vendor-products', () => ({
  useVendorProducts: vi.fn().mockImplementation(() => ({
    data: mockVendorProductsResult,
    isLoading: false,
  })),
}));

// Mock toast
const mockShowToast = vi.fn();
vi.mock('@/shared/ui', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useToast: () => ({
      showToast: mockShowToast,
    }),
  };
});

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const mockUnqualifiedGroup: CalculatedVendorGroup = {
  vendor: {
    id: 'vendor-1',
    name: 'HTX Nông Sản Suối Giàng',
    slug: 'htx-suoi-giang',
    provinceName: 'Yên Bái',
  },
  allVendorItemsSelected: true,
  items: [
    {
      id: 'item-1',
      productId: 'prod-1',
      productName: 'Trà Shan Tuyết Cổ Thụ',
      productSlug: 'tra-shan-tuyet-co-thu',
      productSummary: 'Trà búp 1 tôm 2 lá',
      thumbnailUrl: 'https://images.unsplash.com/tea.jpg',
      variantId: 'var-1',
      variantName: 'Hộp 200g',
      sku: 'TEA-200G',
      unitLabel: 'Hộp',
      formattedVariantAttributes: 'Hộp 200g',
      weightGrams: 500,
      unitPriceMinor: 155000,
      originalUnitPriceMinor: 155000,
      isFlashSaleApplied: false,
      quantity: 1,
      stockQuantity: 20,
      lineTotalMinor: 155000,
      isSelected: true,
      isPerishable: false,
      shelfLifeDays: 365,
      availabilityStatus: 'AVAILABLE',
    },
  ],
  subOrderQuote: {
    rawSubtotalMinor: 155000,
    estimatedShippingFeeMinor: 28000,
    totalWeightGrams: 500,
    isCodEligible: true,
    codIneligibilityReason: null,
    appliedVendorVoucher: null,
    subOrderValueAfterVendorVoucherMinor: 155000,
    allocatedPlatformDiscountMinor: 0,
    allocatedShippingDiscountMinor: 0,
    subOrderPayableMinor: 183000,
    shippingUpsell: {
      thresholdMinor: 200000,
      currentSubtotalMinor: 155000,
      remainingMinor: 45000,
      discountRewardMinor: 20000,
      progressPercent: 77,
      isQualified: false,
      freeWeightCapacityGrams: 500,
    },
  },
};

const mockQualifiedGroup: CalculatedVendorGroup = {
  vendor: {
    id: 'vendor-1',
    name: 'HTX Nông Sản Suối Giàng',
    slug: 'htx-suoi-giang',
    provinceName: 'Yên Bái',
  },
  allVendorItemsSelected: true,
  items: [
    {
      id: 'item-1',
      productId: 'prod-1',
      productName: 'Trà Shan Tuyết Cổ Thụ',
      productSlug: 'tra-shan-tuyet-co-thu',
      productSummary: 'Trà búp 1 tôm 2 lá',
      thumbnailUrl: 'https://images.unsplash.com/tea.jpg',
      variantId: 'var-1',
      variantName: 'Hộp 200g',
      sku: 'TEA-200G',
      unitLabel: 'Hộp',
      formattedVariantAttributes: 'Hộp 200g',
      weightGrams: 600,
      unitPriceMinor: 240000,
      originalUnitPriceMinor: 240000,
      isFlashSaleApplied: false,
      quantity: 1,
      stockQuantity: 20,
      lineTotalMinor: 240000,
      isSelected: true,
      isPerishable: false,
      shelfLifeDays: 365,
      availabilityStatus: 'AVAILABLE',
    },
  ],
  subOrderQuote: {
    rawSubtotalMinor: 240000,
    estimatedShippingFeeMinor: 28000,
    totalWeightGrams: 600,
    isCodEligible: true,
    codIneligibilityReason: null,
    appliedVendorVoucher: null,
    subOrderValueAfterVendorVoucherMinor: 240000,
    allocatedPlatformDiscountMinor: 0,
    allocatedShippingDiscountMinor: 0,
    subOrderPayableMinor: 268000,
    shippingUpsell: {
      thresholdMinor: 200000,
      currentSubtotalMinor: 240000,
      remainingMinor: 0,
      discountRewardMinor: 20000,
      progressPercent: 100,
      isQualified: true,
      freeWeightCapacityGrams: 400,
    },
  },
};

describe('Cart Shipping Upsell Progress (US-4.1 - TDD)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('F1: hiển thị thanh tiến trình, số tiền cần mua thêm và nút Gom thêm hàng khi chưa đạt ngưỡng', () => {
    renderWithProviders(<CartVendorGroupCard group={mockUnqualifiedGroup} />);

    // Kiểm tra câu thông điệp tiến trình gom đơn
    const messageEl = screen.getByTestId('shipping-upsell-message-vendor-1');
    expect(messageEl).toBeInTheDocument();
    expect(messageEl.textContent).toMatch(/Mua thêm/i);
    expect(messageEl.textContent).toMatch(/45\.000/);
    expect(messageEl.textContent).toMatch(/20\.000/);

    // Kiểm tra thanh progress bar (77%)
    const progressEl = screen.getByRole('progressbar');
    expect(progressEl).toBeInTheDocument();
    expect(progressEl).toHaveAttribute('aria-valuenow', '77');

    // Nút Gom thêm hàng cùng HTX
    const toggleBundleBtn = screen.getByTestId('toggle-vendor-quick-bundle-vendor-1');
    expect(toggleBundleBtn).toBeInTheDocument();
    expect(toggleBundleBtn).toHaveTextContent(/Gom thêm hàng cùng HTX/i);
  });

  it('F2: hiển thị trạng thái đã đạt điều kiện gom đơn (100%) khi đạt hoặc vượt ngưỡng', () => {
    renderWithProviders(<CartVendorGroupCard group={mockQualifiedGroup} />);

    const messageEl = screen.getByTestId('shipping-upsell-message-vendor-1');
    expect(messageEl).toBeInTheDocument();
    expect(messageEl.textContent).toMatch(/Đã đủ điều kiện/i);
    expect(messageEl.textContent).toMatch(/20\.000/);

    const progressEl = screen.getByRole('progressbar');
    expect(progressEl).toHaveAttribute('aria-valuenow', '100');
  });

  it('F3: hiển thị dung lượng cân nặng còn trống trong nấc cước bưu chính hiện tại', () => {
    renderWithProviders(<CartVendorGroupCard group={mockQualifiedGroup} />);

    const weightCapEl = screen.getByTestId('shipping-upsell-weight-cap-vendor-1');
    expect(weightCapEl).toBeInTheDocument();
    expect(weightCapEl.textContent).toMatch(/Còn trống 400g/i);
  });

  it('F4: bấm nút "Gom thêm hàng cùng HTX" mở khay gợi ý và hiển thị sản phẩm của HTX', async () => {
    renderWithProviders(<CartVendorGroupCard group={mockUnqualifiedGroup} />);

    const toggleBundleBtn = screen.getByTestId('toggle-vendor-quick-bundle-vendor-1');
    fireEvent.click(toggleBundleBtn);

    // Khay gợi ý gom đơn xuất hiện
    await waitFor(() => {
      expect(screen.getByTestId('vendor-quick-bundle-drawer-vendor-1')).toBeInTheDocument();
    });

    // Hiển thị sản phẩm gợi ý cùng HTX
    expect(screen.getByText('Mật Ong Bạc Hà Mèo Vạc')).toBeInTheDocument();
    expect(screen.getByText('Trà Cổ Thụ Suối Giàng')).toBeInTheDocument();

    // Có link tới trang Storefront của HTX
    const storefrontLink = screen.getByTestId('vendor-storefront-upsell-link-vendor-1');
    expect(storefrontLink).toHaveAttribute('href', '/vendors/htx-suoi-giang');
  });

  it('F5: bấm nút "+ Thêm vào giỏ" trên sản phẩm gợi ý gọi useAddToCart với variantId tương ứng', async () => {
    renderWithProviders(<CartVendorGroupCard group={mockUnqualifiedGroup} />);

    const toggleBundleBtn = screen.getByTestId('toggle-vendor-quick-bundle-vendor-1');
    fireEvent.click(toggleBundleBtn);

    await waitFor(() => {
      expect(screen.getByTestId('quick-bundle-add-btn-prod-bundle-1')).toBeInTheDocument();
    });

    const addBtn = screen.getByTestId('quick-bundle-add-btn-prod-bundle-1');
    fireEvent.click(addBtn);

    expect(mockAddToCartMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        variantId: 'var-bundle-1',
        quantity: 1,
      }),
      expect.anything(),
    );
  });
});
