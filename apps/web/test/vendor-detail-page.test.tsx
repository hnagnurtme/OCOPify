import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { VendorCollectionDetailPage, VendorDetailPage } from '@/features/vendors';
import { ToastProvider } from '@/shared/ui';

describe('VendorDetailPage Feature Slice', () => {
  let queryClient: QueryClient;

  const mockVendor = {
    id: 'ven-1',
    slug: 'htx-suoi-giang',
    displayName: 'Hợp Tác Xã Nông Nghiệp Suối Giàng',
    description: 'Chuyên sản xuất và phân phối Trà Shan Tuyết cổ thụ Suối Giàng OCOP 5 sao.',
    publishedProductCount: 24,
    fiveStarProductCount: 12,
    ratingAverage: 4.9,
    ratingCount: 348,
    followerCount: 1540,
    chatResponseRate: 98,
    farmerCount: 300,
    totalSoldCount: 3200,
    logo: {
      url: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09',
      altText: 'Logo HTX Suối Giàng',
    },
    cover: {
      url: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09',
      altText: 'Cover HTX Suối Giàng',
    },
    location: {
      provinceCode: 'YB',
      provinceName: 'Yên Bái',
      regionCode: 'TDMNPB',
      regionName: 'Trung du & Miền núi phía Bắc',
    },
  };

  const mockVouchers = [
    {
      id: 'vouc-1',
      code: 'GIAM10K',
      title: 'Giảm 10.000đ cho đơn từ 200.000đ',
      discountType: 'FIXED_AMOUNT',
      discountValue: 10000,
      minOrderValueMinor: 200000,
      maxDiscountMinor: null,
      expiresAt: '2026-12-31T23:59:59.000Z',
      isActive: true,
    },
    {
      id: 'vouc-2',
      code: 'FREESHIP',
      title: 'Miễn phí vận chuyển toàn quốc',
      discountType: 'PERCENTAGE',
      discountValue: 10,
      minOrderValueMinor: 500000,
      maxDiscountMinor: 50000,
      expiresAt: '2026-12-31T23:59:59.000Z',
      isActive: true,
    },
  ];

  const mockStory = {
    id: 'story-1',
    title: 'Hành Trình Gìn Giữ Cây Trà Shan Tuyết Suối Giàng',
    slug: 'hanh-trinh-tra-shan-tuyet-suoi-giang',
    excerpt: 'Câu chuyện về 300 hộ đồng bào Mông gìn giữ búp chè cổ thụ.',
    body: 'Nằm ở độ cao gần 1.400 mét so với mực nước biển, Suối Giàng (Văn Chấn, Yên Bái) là quê hương của những cây chè Shan Tuyết cổ thụ hàng trăm năm tuổi.',
    farmerCount: 300,
    totalSoldCount: 3200,
    ocopCertifiedPercent: 100,
    cover: {
      url: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09',
      altText: 'Vườn chè Suối Giàng',
    },
  };

  const mockProducts = {
    data: [
      {
        id: 'prod-1',
        slug: 'tra-shan-tuyet-co-thu-suoi-giang',
        name: 'Trà Shan Tuyết Cổ Thụ Suối Giàng Thượng Hạng',
        priceMinor: 289000,
        originalPriceMinor: 340000,
        ratingAverage: 4.9,
        ratingCount: 348,
        soldCount: 1800,
        ocopStarRating: 5,
        currencyCode: 'VND',
        thumbnail: {
          url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3',
          altText: 'Trà Shan Tuyết',
          width: 800,
          height: 800,
        },
        origin: {
          provinceCode: 'YB',
          provinceName: 'Yên Bái',
          regionCode: 'TDMNPB',
          regionName: 'Trung du & Miền núi phía Bắc',
        },
        vendor: {
          id: 'ven-1',
          slug: 'htx-suoi-giang',
          displayName: 'Hợp Tác Xã Nông Nghiệp Suối Giàng',
        },
      },
    ],
    meta: {
      page: 1,
      limit: 12,
      total: 1,
      totalPages: 1,
    },
  };

  const mockCollections = {
    data: [
      {
        id: 'col-1',
        slug: 'tra-thuong-hang-ocop-5-sao',
        title: 'Bộ Sưu Tập Trà Thượng Hạng OCOP 5 Sao',
        description: 'Tuyển chọn các phẩm trà Shan Tuyết thượng hạng đạt chứng nhận 5 sao.',
        productCount: 4,
        previewThumbnails: ['https://images.unsplash.com/photo-1576092768241-dec231879fc3'],
        remainingProductCount: 3,
        cover: {
          url: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09',
          altText: 'Bộ sưu tập',
        },
      },
    ],
    meta: {
      page: 1,
      limit: 6,
      total: 1,
      totalPages: 1,
    },
  };

  const mockCollectionDetail = {
    id: 'col-1',
    slug: 'tra-thuong-hang-ocop-5-sao',
    title: 'Bộ Sưu Tập Trà Thượng Hạng OCOP 5 Sao',
    description: 'Tuyển chọn các phẩm trà Shan Tuyết thượng hạng đạt chứng nhận 5 sao.',
    productCount: 4,
    cover: {
      url: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09',
      altText: 'Banner BST',
    },
    vendor: {
      id: 'ven-1',
      slug: 'htx-suoi-giang',
      displayName: 'Hợp Tác Xã Nông Nghiệp Suối Giàng',
    },
    products: [
      {
        id: 'prod-1',
        slug: 'tra-shan-tuyet-co-thu-suoi-giang',
        name: 'Trà Shan Tuyết Cổ Thụ Suối Giàng Thượng Hạng',
        thumbnail: {
          url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3',
          altText: 'Trà Shan Tuyết',
        },
        priceMinor: 289000,
        ratingAverage: 4.9,
        ratingCount: 348,
        soldCount: 1800,
        ocopStarRating: 5,
        provinceName: 'Yên Bái',
      },
    ],
    productsMeta: {
      page: 1,
      limit: 8,
      total: 1,
      totalPages: 1,
    },
    otherCollections: [
      {
        id: 'col-2',
        slug: 'tra-dac-san-tay-bac',
        title: 'Trà Đặc Sản Tây Bắc',
        productCount: 6,
        cover: null,
      },
    ],
  };

  beforeEach(() => {
    window.scrollTo = vi.fn();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });

    const fetchMock = vi.fn((url: string) => {
      const u = url;

      if (u.includes('/vouchers')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: mockVouchers }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/story')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: mockStory }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/collections/')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: mockCollectionDetail }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/collections')) {
        return Promise.resolve(
          new Response(JSON.stringify(mockCollections), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/products')) {
        return Promise.resolve(
          new Response(JSON.stringify(mockProducts), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/categories')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 'cat-1',
                  name: 'Trà Shan Tuyết',
                  slug: 'tra-shan-tuyet',
                  productCount: 4,
                },
              ],
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      }

      if (u.includes('/api/v1/vendors/')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: mockVendor }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/api/v1/geography/regions')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      return Promise.resolve(
        new Response(JSON.stringify({ data: null }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    vi.stubGlobal('fetch', fetchMock);
  });

  const renderComponent = (initialEntries = ['/vendors/htx-suoi-giang']) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <Routes>
              <Route path="/vendors/:slug" element={<VendorDetailPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
  };

  it('renders vendor header info correctly with dynamic stats and follow button', async () => {
    renderComponent();

    expect(await screen.findByText('Hợp Tác Xã Nông Nghiệp Suối Giàng')).toBeInTheDocument();

    // Verify stats
    expect(screen.getByText('1.5k')).toBeInTheDocument(); // followerCount
    expect(screen.getByText('98%')).toBeInTheDocument(); // chatResponseRate
    expect(screen.getByText('4.9')).toBeInTheDocument(); // ratingAverage

    // Click Follow button
    const followBtn = screen.getByRole('button', { name: /theo dõi/i });
    expect(followBtn).toBeInTheDocument();
    fireEvent.click(followBtn);

    // Follow state changes to Following
    expect(await screen.findByText(/đang theo dõi/i)).toBeInTheDocument();
  });

  it('renders storefront tab with vouchers and cooperative story section', async () => {
    renderComponent();

    // Vouchers section
    expect(await screen.findByText(/GIAM10K/i)).toBeInTheDocument();
    expect(screen.getByText(/FREESHIP/i)).toBeInTheDocument();

    // Cooperative story section
    expect(
      await screen.findByText(/Hành Trình Gìn Giữ Cây Trà Shan Tuyết Suối Giàng/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/300\+/i)).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();

    // Vendor specific category in sidebar
    expect(await screen.findByText('Trà Shan Tuyết')).toBeInTheDocument();
  });

  it('navigates to "Tất cả sản phẩm" tab and displays sort toolbar and products', async () => {
    renderComponent(['/vendors/htx-suoi-giang?tab=products']);

    expect(
      await screen.findByText('Trà Shan Tuyết Cổ Thụ Suối Giàng Thượng Hạng'),
    ).toBeInTheDocument();

    // Sort toolbar buttons
    expect(screen.getByRole('button', { name: /phổ biến/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /mới nhất/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /bán chạy/i })).toBeInTheDocument();
  });

  it('navigates to "Bộ sưu tập" tab and displays collections grid', async () => {
    renderComponent(['/vendors/htx-suoi-giang?tab=collections']);

    expect(await screen.findByText('Bộ Sưu Tập Trà Thượng Hạng OCOP 5 Sao')).toBeInTheDocument();

    // Remaining count indicator +3
    expect(screen.getByText('+3')).toBeInTheDocument();
  });

  it('renders collection detail page with hero banner and collection products', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter
            initialEntries={['/vendors/htx-suoi-giang/collections/tra-thuong-hang-ocop-5-sao']}
          >
            <Routes>
              <Route
                path="/vendors/:slug/collections/:collectionSlug"
                element={<VendorCollectionDetailPage />}
              />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );

    // Hero banner collection title
    expect(
      await screen.findByRole('heading', { name: 'Bộ Sưu Tập Trà Thượng Hạng OCOP 5 Sao' }),
    ).toBeInTheDocument();

    // Product inside collection
    expect(screen.getByText('Trà Shan Tuyết Cổ Thụ Suối Giàng Thượng Hạng')).toBeInTheDocument();

    // Related collections section
    expect(screen.getByText('Trà Đặc Sản Tây Bắc')).toBeInTheDocument();
  });
});
