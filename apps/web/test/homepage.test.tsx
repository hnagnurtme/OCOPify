import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import { HomePage } from '@/features/home';
import { ToastProvider } from '@/shared/ui';

describe('OCOPify Homepage (Figma & Master Data Integration)', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'anonymous', accessToken: null, user: null });
  });

  const mockBanner = {
    id: 'b-1',
    title: 'Khám phá đặc sản OCOP Việt Nam',
    description: 'Chính hãng từ các nhà sản xuất và hợp tác xã địa phương trên toàn quốc.',
    desktopImage: { url: 'https://cdn.example.com/banner.jpg', altText: 'Banner' },
    cta: { type: 'CATALOG', label: 'Khám phá ngay' },
    sortOrder: 1,
  };

  const mockCategory = {
    id: 'c-1',
    name: 'Nông sản chế biến',
    slug: 'nong-san-che-bien',
    sortOrder: 1,
    subcategories: [],
  };

  const mockRegion = {
    code: 'DONG_BAC',
    name: 'Đông Bắc Bộ',
    slug: 'dong-bac-bo',
    sortOrder: 1,
  };

  const mockFlashSaleCampaign = {
    id: 'fs-1',
    name: 'Flash Sale Mùa Vụ Thu Đông',
    slug: 'flash-sale-mua-vu-thu-dong',
    startsAt: new Date(Date.now() - 3600000).toISOString(),
    endsAt: new Date(Date.now() + 86400000).toISOString(),
    serverTime: new Date().toISOString(),
  };

  const mockFlashProduct = {
    id: 'fse-1',
    salePriceMinor: 176000,
    discountPercent: 20,
    stockQuantity: 100,
    soldQuantity: 12,
    product: {
      id: 'p-1',
      slug: 'mat-ong-hoa-rung-tam-dao-500ml',
      name: 'Mật ong hoa rừng Tam Đảo 500ml',
      priceMinor: 220000,
      ocopStarRating: 4,
      thumbnail: { url: 'https://cdn.example.com/honey.webp', altText: 'Mật ong' },
      origin: { provinceCode: '26', provinceName: 'Vĩnh Phúc', regionCode: 'DONG_BAC' },
      vendor: { id: 'v-1', slug: 'htx-tam-dao', displayName: 'HTX Tam Đảo' },
    },
  };

  const mockProduct = {
    id: 'p-2',
    slug: 'bach-tra-shan-tuyet-suoi-giang',
    name: 'Bạch Trà Shan Tuyết Cổ Thụ Suối Giàng',
    summary: 'Búp trà phủ lớp tuyết bạc tinh khiết từ cây cổ thụ hơn 300 năm tuổi.',
    priceMinor: 650000,
    ocopStarRating: 5,
    thumbnail: { url: 'https://cdn.example.com/tea.webp', altText: 'Bạch trà' },
    origin: { provinceCode: '15', provinceName: 'Yên Bái', regionCode: 'TAY_BAC' },
    vendor: { id: 'v-2', slug: 'htx-suoi-giang', displayName: 'HTX Suối Giàng' },
  };

  const mockVendor = {
    id: 'v-2',
    slug: 'htx-suoi-giang',
    displayName: 'HTX Nông Nghiệp Suối Giàng',
    publishedProductCount: 18,
    fiveStarProductCount: 2,
    ratingAverage: 4.9,
    ratingCount: 420,
    logo: { url: 'https://cdn.example.com/logo.webp' },
    cover: { url: 'https://cdn.example.com/cover.webp' },
    location: { provinceCode: '15', provinceName: 'Yên Bái' },
  };

  const mockStory = {
    id: 's-1',
    slug: 'hanh-trinh-300-nam-tra-shan-tuyet',
    title: 'Hành trình 300 năm của những gốc trà cổ thụ trên đỉnh mây Suối Giàng',
    excerpt: 'Những cây trà cổ thụ đứng sừng sững giữa ngàn mây mù quanh năm...',
    readingTimeMinutes: 12,
    publishedAt: new Date().toISOString(),
    cover: { url: 'https://cdn.example.com/story.webp', altText: 'Câu chuyện trà' },
    location: { provinceCode: '15', provinceName: 'Yên Bái' },
  };

  function setupFetchMock(banners: unknown[] = []) {
    const fetchMock = vi.fn((url: string) => {
      const u = url;

      if (u.includes('/api/v1/auth/refresh')) {
        return Promise.resolve(
          new Response(JSON.stringify({ status: 401, title: 'Unauthorized' }), { status: 401 }),
        );
      }

      if (u.includes('/api/v1/browsing-sessions')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { sessionId: 'sess-123', isNew: true, expiresAt: '2026-12-31' },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/banners')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: banners }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/api/v1/categories')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [mockCategory] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/api/v1/geography/regions')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [mockRegion] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/api/v1/flash-sales/current')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: mockFlashSaleCampaign }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/api/v1/flash-sales/') && u.includes('/products')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: [mockFlashProduct], meta: { total: 1, page: 1, limit: 10 } }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      }

      if (u.includes('/api/v1/recommendations/products')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [mockProduct],
              meta: {
                total: 1,
                page: 1,
                totalPages: 1,
                limit: 10,
                mode: 'CURATED',
                recommendationId: 'rec-1',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/provinces/map-stats')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                totalProvinces: 34,
                totalProducts: 100,
                totalVendors: 50,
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
                    topVendorNames: ['HTX Nông Nghiệp Mộc Châu'],
                  },
                ],
              },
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
              meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/vendors')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [mockVendor],
              meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/stories')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [mockStory],
              meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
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

    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  function renderHomePage() {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/']}>
            <HomePage />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
  }

  it('renders Storefront Header with brand logo, nav links and utilities matching Figma', async () => {
    setupFetchMock();
    renderHomePage();

    // Verify OCOPify logo
    const brandLogos = await screen.findAllByText('OCOPIFY');
    expect(brandLogos.length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Đặc sản & Nông sản Việt Nam')[0]).toBeInTheDocument();

    // Verify Navigation links
    expect(screen.getByText('Trang chủ')).toBeInTheDocument();
    expect(screen.getByText('Danh mục')).toBeInTheDocument();
    expect(screen.getByText('OCOP')).toBeInTheDocument();
    expect(screen.getByText('Đặc sản vùng miền')).toBeInTheDocument();
    expect(screen.getByText('Ưu đãi')).toBeInTheDocument();
    expect(screen.getByText('Câu chuyện')).toBeInTheDocument();
  });

  it('renders Hero Section with official OCOP badge and value checkpoints matching Figma', async () => {
    setupFetchMock();
    renderHomePage();

    expect(await screen.findByText('Sàn Thương Mại OCOP Chính Thức')).toBeInTheDocument();
    expect(screen.getByText('100% OCOP 3-5 Sao')).toBeInTheDocument();
    expect(screen.getByText('Truy xuất QR minh bạch')).toBeInTheDocument();
    expect(screen.getByText('Giao tận vườn')).toBeInTheDocument();
    expect(screen.getByText('Tìm hiểu chuẩn OCOP')).toBeInTheDocument();
  });

  it('renders the published banner below the stories and keeps the hero', async () => {
    setupFetchMock([mockBanner]);
    renderHomePage();

    expect(await screen.findByText('Khám phá đặc sản OCOP Việt Nam')).toBeInTheDocument();
    const carousel = screen.getByRole('region', { name: 'Banner trang chủ' });
    expect(within(carousel).getByRole('link', { name: /Khám phá ngay/ })).toHaveAttribute(
      'href',
      '/catalog',
    );
    expect(screen.getByText('Sàn Thương Mại OCOP Chính Thức')).toBeInTheDocument();
  });

  it('renders Flash Sale Section with countdown timer and products grid matching Figma', async () => {
    setupFetchMock();
    renderHomePage();

    expect(await screen.findByText('Flash Sale Mùa Vụ Thu Đông')).toBeInTheDocument();
    expect(screen.getByText('Xem tất cả Flash Sale')).toBeInTheDocument();
    expect(await screen.findByText('Mật ong hoa rừng Tam Đảo 500ml')).toBeInTheDocument();
    expect(screen.getByText('-20%')).toBeInTheDocument();
    expect(screen.getByText(/176\.000/i)).toBeInTheDocument();
  });

  it('renders Recommendations Section with Quick Filter Tabs matching Figma', async () => {
    setupFetchMock();
    renderHomePage();

    expect(await screen.findByText('Gợi ý cho bạn')).toBeInTheDocument();
    expect(
      screen.getByText('Sản phẩm tuyển chọn từ các vùng canh tác đạt chuẩn OCOP'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Tất cả').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Bán chạy nhất')).toBeInTheDocument();
    expect(screen.getByText('Đánh giá 5 sao')).toBeInTheDocument();
    expect(screen.getByText('OCOP 5 Sao')).toBeInTheDocument();
  });

  it('renders Featured 5-Star OCOP Products Section matching Figma', async () => {
    setupFetchMock();
    renderHomePage();

    expect(await screen.findByText('TINH HOA QUỐC GIA')).toBeInTheDocument();
    expect(screen.getByText('Sản Phẩm OCOP 5 Sao Tiêu Biểu')).toBeInTheDocument();
    expect(screen.getByText('Xem bảng xếp hạng 5 sao')).toBeInTheDocument();
    const productTitles = await screen.findAllByText('Bạch Trà Shan Tuyết Cổ Thụ Suối Giàng');
    expect(productTitles.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('OCOP 5 Sao Quốc Gia')).toBeInTheDocument();
  });

  it('renders Featured Cooperatives (HTX) Section matching Figma', async () => {
    setupFetchMock();
    renderHomePage();

    expect(await screen.findByText('Cửa Hàng Hợp Tác Xã Nổi Bật')).toBeInTheDocument();
    expect(screen.getByText('Xem tất cả HTX')).toBeInTheDocument();
    expect(await screen.findByText('HTX Nông Nghiệp Suối Giàng')).toBeInTheDocument();
    expect(screen.getByText('18 Sản phẩm OCOP')).toBeInTheDocument();
    expect(screen.getByText('2 Sản phẩm 5 Sao')).toBeInTheDocument();
  });

  it('renders Stories Section with cultural narratives matching Figma', async () => {
    setupFetchMock();
    renderHomePage();

    expect(await screen.findByText('HỒN ĐẤT - HỒN NGƯỜI')).toBeInTheDocument();
    expect(screen.getByText('Câu Chuyện')).toBeInTheDocument();
    expect(
      await screen.findByText(
        'Hành trình 300 năm của những gốc trà cổ thụ trên đỉnh mây Suối Giàng',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('12 phút đọc')).toBeInTheDocument();
  });

  it('renders Storefront Footer with official certification and payment partners matching Figma', async () => {
    setupFetchMock();
    renderHomePage();

    expect(
      await screen.findByText(
        'Nền tảng kết nối trực tiếp nông sản OCOP chuẩn ATTP đến mọi gia đình.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Hotline: 1900 6868 (8:00 - 21:00)')).toBeInTheDocument();
    expect(screen.getByText('CHỨNG NHẬN & THANH TOÁN')).toBeInTheDocument();
    expect(
      screen.getByAltText(/Chứng nhận Bộ Công Thương và Đối tác thanh toán ZaloPay, MoMo, VNPAY/i),
    ).toBeInTheDocument();
  });
});
