import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProductDetailPage } from '@/features/products';
import { ToastProvider } from '@/shared/ui';

describe('ProductDetailPage Feature Slice', () => {
  let queryClient: QueryClient;

  const mockProduct = {
    id: 'prod-1',
    slug: 'tra-shan-tuyet-co-thu-suoi-giang',
    name: 'Trà Shan Tuyết Cổ Thụ Suối Giàng Thượng Hạng',
    summary: 'Trà Shan Tuyết cổ thụ 100-300 năm tuổi',
    description: 'Trà đặc sản OCOP 5 sao quốc gia từ Yên Bái',
    ocopStarRating: 5,
    priceMinor: 289000,
    currencyCode: 'VND',
    soldCount: 1800,
    ratingAverage: 4.9,
    ratingCount: 348,
    defaultVariantId: 'var-1',
    defaultVariantName: 'Hộp thiếc 200g',
    thumbnail: {
      url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3',
      altText: 'Trà Shan Tuyết',
      width: 800,
      height: 800,
    },
    images: [
      {
        url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3',
        altText: 'Trà Shan Tuyết',
        width: 800,
        height: 800,
      },
    ],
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
    category: {
      id: 'cat-1',
      slug: 'che-tra-kho',
      name: 'Chè - Trà Khô',
      parentId: null,
    },
    variants: [
      {
        id: 'var-1',
        sku: 'TRA-200G',
        name: 'Hộp thiếc 200g',
        priceMinor: 289000,
        originalPriceMinor: 340000,
        stockQuantity: 84,
        currencyCode: 'VND',
        isDefault: true,
      },
      {
        id: 'var-2',
        sku: 'TRA-100G',
        name: 'Hộp Kraft 100g',
        priceMinor: 155000,
        stockQuantity: 50,
        currencyCode: 'VND',
        isDefault: false,
      },
    ],
    certification: {
      starRating: 5,
      certificateNumber: '1214/QĐ-BNN-VPĐP',
      issuingAuthority: 'Bộ Nông nghiệp & PTNT',
      issuedAt: '2024-01-01T00:00:00.000Z',
      expiresAt: '2027-01-01T00:00:00.000Z',
      documentUrl:
        'https://storage.ocopify.vn/vendor-certifications/prod-1/quyet-dinh-ocop.webp?X-Amz-Expires=600',
    },
  };

  const mockReviews = {
    data: [
      {
        id: 'rev-1',
        reviewerName: 'Trần Hoàng Nam',
        reviewerAvatarUrl: null,
        rating: 5,
        content: 'Trà rất thơm, nước vàng ong rất đẹp.',
        media: [],
        variantName: 'Hộp thiếc 200g',
        isVerifiedPurchase: true,
        helpfulCount: 12,
        vendorReply: 'Cảm ơn bạn đã tin tưởng!',
        vendorReplyAt: '2026-05-01T00:00:00.000Z',
        createdAt: '2026-04-30T01:50:00.000Z',
      },
    ],
    summary: {
      averageRating: 4.9,
      totalReviews: 348,
      breakdown: { 5: 290, 4: 45, 3: 10, 2: 2, 1: 1 },
      mediaCount: 128,
    },
    meta: {
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    },
  };

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });

    const fetchMock = vi.fn((url: string) => {
      const u = url;

      if (u.includes('/api/v1/auth/refresh')) {
        return Promise.resolve(
          new Response(JSON.stringify({ status: 401, title: 'Unauthorized' }), { status: 401 }),
        );
      }

      if (u.includes('/reviews')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: mockReviews }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/api/v1/products/tra-shan-tuyet-co-thu-suoi-giang')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: mockProduct }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/api/v1/vendors/htx-suoi-giang/products')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: [], meta: { page: 1, limit: 12, total: 0, totalPages: 0 } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/vendors/htx-suoi-giang')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: 'ven-1',
                slug: 'htx-suoi-giang',
                displayName: 'Hợp Tác Xã Nông Nghiệp Suối Giàng',
                description: '',
                logo: null,
                cover: null,
                location: {
                  provinceCode: 'YB',
                  provinceName: 'Yên Bái',
                  regionCode: 'TDMNPB',
                  regionName: 'Trung du & Miền núi phía Bắc',
                },
                publishedProductCount: 12,
                fiveStarProductCount: 2,
                ratingAverage: 4.9,
                ratingCount: 348,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/categories')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      if (u.includes('/api/v1/regions')) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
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
  });

  it('renders product details, pricing, badges, and tabs', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/products/tra-shan-tuyet-co-thu-suoi-giang']}>
            <Routes>
              <Route path="/products/:slug" element={<ProductDetailPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );

    // Title and Vendor
    expect(
      await screen.findByRole('heading', {
        name: 'Trà Shan Tuyết Cổ Thụ Suối Giàng Thượng Hạng',
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Hợp Tác Xã Nông Nghiệp Suối Giàng')[0]).toBeInTheDocument();

    // Price & Stock
    expect(screen.getAllByText(/289\.000/)[0]).toBeInTheDocument();
    expect(screen.getByText('Còn lại 84 hộp tại kho')).toBeInTheDocument();

    // Tab 1 Specifications by default
    expect(screen.getByText('Bảng chỉ tiêu kỹ thuật & Chất lượng cảm quan')).toBeInTheDocument();
    expect(screen.getByText('Giấy chứng nhận OCOP')).toBeInTheDocument();

    // Click "Xem chứng nhận đầy đủ" button opens popup modal
    const viewCertBtn = screen.getAllByRole('button', { name: /Xem chứng nhận đầy đủ/i })[0];
    if (viewCertBtn) {
      fireEvent.click(viewCertBtn);
      expect(await screen.findByRole('dialog')).toBeInTheDocument();
    }

    // Switch to Tab 2 Story
    const storyTab = screen.getByRole('button', { name: /Câu chuyện OCOP/i });
    fireEvent.click(storyTab);
    expect(
      await screen.findByText('Trà đặc sản OCOP 5 sao quốc gia từ Yên Bái'),
    ).toBeInTheDocument();

    // Switch to Tab 3 Reviews
    const reviewsTab = screen.getByRole('button', { name: /Đánh giá sản phẩm/i });
    fireEvent.click(reviewsTab);
    expect(await screen.findByText('Trà rất thơm, nước vàng ong rất đẹp.')).toBeInTheDocument();
  });

  it('shows honest empty certificate scan state instead of mock Unsplash photo when documentUrl is null', async () => {
    const productWithoutCertScan = {
      ...mockProduct,
      slug: 'sua-chua-hieu-con-bo-vang',
      certification: {
        ...mockProduct.certification,
        documentUrl: null,
      },
    };

    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/api/v1/products/sua-chua-hieu-con-bo-vang')) {
          return Promise.resolve(
            new Response(JSON.stringify({ data: productWithoutCertScan }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ data: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }),
    );

    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={['/products/sua-chua-hieu-con-bo-vang']}>
            <Routes>
              <Route path="/products/:slug" element={<ProductDetailPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Chưa có bản chụp quyết định đính kèm.')).toBeInTheDocument();
    expect(
      screen.queryByAltText(`Giấy chứng nhận OCOP ${productWithoutCertScan.name}`),
    ).not.toBeInTheDocument();
  });
});
