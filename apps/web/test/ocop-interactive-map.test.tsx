import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OcopInteractiveMapSection } from '@/features/home/components/sections/ocop-interactive-map-section';
import { ToastContext } from '@/shared/ui/use-toast';

describe('OcopInteractiveMapSection (Figma Frame 366:17664)', () => {
  const showToastMock = vi.fn();

  const mockStats = {
    totalProvinces: 34,
    totalProducts: 148,
    totalVendors: 62,
    provinces: [
      {
        provinceCode: 'SL',
        provinceName: 'Tỉnh Sơn La',
        regionCode: 'TDMNPB',
        productCount: 42,
        fiveStarCount: 12,
        fourStarCount: 18,
        threeStarCount: 12,
        vendorCount: 8,
        topVendorNames: ['HTX Nông Nghiệp Mộc Châu', 'HTX Ara-Châu'],
      },
      {
        provinceCode: 'HN',
        provinceName: 'Thành phố Hà Nội',
        regionCode: 'DBSH',
        productCount: 65,
        fiveStarCount: 25,
        fourStarCount: 30,
        threeStarCount: 10,
        vendorCount: 15,
        topVendorNames: ['Làng gốm Bát Tràng', 'Trà sen Quảng An'],
      },
      {
        provinceCode: 'DL',
        provinceName: 'Tỉnh Đắk Lắk',
        regionCode: 'TN',
        productCount: 38,
        fiveStarCount: 10,
        fourStarCount: 20,
        threeStarCount: 8,
        vendorCount: 7,
        topVendorNames: ['HTX Cà phê Buôn Ma Thuột'],
      },
    ],
  };

  const mockProduct = {
    id: 'p-sl-1',
    slug: 'ca-phe-arabica-moc-chau',
    name: 'Cà phê Arabica Mộc Châu Sơn La',
    summary: 'Cà phê nguyên chất độ cao 1.000m',
    defaultVariantId: 'var-sl-1',
    defaultVariantName: 'Túi 500g',
    priceMinor: 150000,
    currencyCode: 'VND',
    soldCount: 420,
    ratingAverage: 4.9,
    ratingCount: 35,
    ocopStarRating: 5,
    thumbnail: { url: 'https://cdn.example.com/cafe.webp', altText: 'Cà phê' },
    origin: {
      provinceCode: 'SL',
      provinceName: 'Tỉnh Sơn La',
      regionCode: 'TDMNPB',
      regionName: 'Tây Bắc',
    },
    vendor: { id: 'v-1', slug: 'htx-moc-chau', displayName: 'HTX Nông Nghiệp Mộc Châu' },
  };

  function setupFetchMock() {
    return vi.fn((url: string) => {
      const u = url;

      if (u.includes('/api/v1/provinces/map-stats')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: mockStats }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/api/v1/regions')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [
                { code: 'DBSH', name: 'Đồng bằng sông Hồng' },
                { code: 'TDMNPB', name: 'Trung du và miền núi phía Bắc' },
                { code: 'TN', name: 'Tây Nguyên' },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/products')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [mockProduct],
              meta: { total: 1, page: 1, limit: 4, totalPages: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/cart/items')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { id: 'cart-1', items: [{ id: 'item-1', variantId: 'var-sl-1', quantity: 1 }] },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      return Promise.resolve(
        new Response(JSON.stringify({ data: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });
  }

  function renderComponent(
    defaultMapView: 'tile' | 'svg' = 'svg',
    initialEntries: string[] = ['/map'],
  ) {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <ToastContext.Provider
          value={{
            toasts: [],
            showToast: showToastMock,
            removeToast: vi.fn(),
          }}
        >
          <MemoryRouter initialEntries={initialEntries}>
            <OcopInteractiveMapSection defaultMapView={defaultMapView} />
          </MemoryRouter>
        </ToastContext.Provider>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', setupFetchMock());
  });

  it('renders section title, subtitle and sovereign island labels', () => {
    renderComponent();

    expect(screen.getByText('HỆ THỐNG ĐỊA LÝ ĐẶC SẢN OCOP QUỐC GIA')).toBeInTheDocument();
    expect(screen.getByText('Bản Đồ Đặc Sản OCOP 63 Tỉnh Thành – OCOPify')).toBeInTheDocument();

    // Verify Vietnamese sovereign archipelagoes are explicitly rendered on the map
    expect(screen.getByText('Q.Đ HOÀNG SA')).toBeInTheDocument();
    expect(screen.getByText('Q.Đ TRƯỜNG SA')).toBeInTheDocument();
    expect(screen.getByText('BIỂN ĐÔNG')).toBeInTheDocument();
  });

  it('displays default selected province (Tỉnh Sơn La) with spotlight KPI metrics', async () => {
    renderComponent();

    // Title & heading
    expect(screen.getByRole('heading', { name: 'Tỉnh Sơn La', level: 3 })).toBeInTheDocument();
    expect(screen.getByText('Hương Vị Địa Đầu Tây Bắc')).toBeInTheDocument();

    // Wait for map-stats query & 2 metrics (Sản phẩm & Nhà cung cấp)
    await waitFor(() => {
      expect(screen.getAllByText('Sản phẩm OCOP').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText('Nhà cung cấp')).toBeInTheDocument();
      expect(screen.getByText('Đơn vị')).toBeInTheDocument();
    });
  });

  it('switches spotlight card when another province pill is clicked', async () => {
    renderComponent();

    // Find Hà Nội pill (first button matching Hà Nội)
    const haNoiPills = screen.getAllByRole('button', { name: /Hà Nội/i });
    expect(haNoiPills.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(haNoiPills[0]!);

    // Should update to Hà Nội
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Thành phố Hà Nội', level: 3 }),
      ).toBeInTheDocument();
      expect(screen.getByText('Tinh Hoa Làng Nghề Thủ Đô')).toBeInTheDocument();
    });
  });

  it('filters provinces when user searches in search input', () => {
    renderComponent();

    const searchInput = screen.getByPlaceholderText(/Tìm sản phẩm OCOP/i);
    fireEvent.change(searchInput, { target: { value: 'Hà Nội' } });

    // Hà Nội should be present
    const haNoiPills = screen.getAllByRole('button', { name: /Hà Nội/i });
    expect(haNoiPills.length).toBeGreaterThanOrEqual(1);

    // Sơn La pill should be excluded from quick selector pills
    expect(screen.queryByRole('button', { name: /^Sơn La$/i })).not.toBeInTheDocument();
  });

  it('renders product cards with functional add-to-cart button', async () => {
    renderComponent();

    // Wait for product card to load
    await waitFor(() => {
      expect(screen.getByText('Cà phê Arabica Mộc Châu Sơn La')).toBeInTheDocument();
    });

    // Click add-to-cart button
    const addButton = screen.getByRole('button', { name: /Thêm .* vào giỏ hàng/i });
    fireEvent.click(addButton);

    // Verify toast is triggered
    await waitFor(() => {
      expect(showToastMock).toHaveBeenCalled();
    });
    const lastCall = showToastMock.mock.calls[0] as [{ type: string; message: string }] | undefined;
    expect(lastCall?.[0].type).toBe('success');
    expect(lastCall?.[0].message).toContain('Cà phê Arabica Mộc Châu Sơn La');
  });

  it('restores province and star filter state from URL parameters (e.g. /map?province=HN&star=5)', () => {
    renderComponent('svg', ['/map?province=HN&star=5']);

    // Should immediately show Hà Nội without resetting
    expect(screen.getByRole('heading', { name: 'Thành phố Hà Nội', level: 3 })).toBeInTheDocument();
    expect(screen.getByText('Đặc sản tiêu biểu OCOP 5 Sao')).toBeInTheDocument();

    // CTA link should preserve both province and star filter
    const ctaLink = screen.getByRole('link', { name: /Khám phá toàn bộ/i });
    expect(ctaLink).toHaveAttribute('href', '/catalog?province=HN&star=5');
  });

  it('updates CTA link and section heading when star filter 3 Sao is selected', async () => {
    renderComponent('svg');

    // Click on "3 Sao" filter button
    const threeStarTab = screen.getByRole('button', { name: /3 Sao/i });
    fireEvent.click(threeStarTab);

    // Spotlight card header and CTA link should update to 3 Sao
    await waitFor(() => {
      expect(screen.getByText(/Đặc sản tiêu biểu OCOP 3 Sao/i)).toBeInTheDocument();
    });

    const ctaLink = screen.getByRole('link', { name: /Khám phá toàn bộ/i });
    expect(ctaLink.getAttribute('href')).toContain('star=3');
  });
});
