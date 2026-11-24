import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SearchResultsPage } from '@/features/catalog';
import { ToastProvider } from '@/shared/ui';

describe('SearchResultsPage Feature Slice', () => {
  let queryClient: QueryClient;

  const mockProduct = {
    id: 'prod-1',
    slug: 'tra-shan-tuyet-co-thu',
    name: 'Trà Shan Tuyết Cổ Thụ Suối Giàng 100g',
    ocopStarRating: 5,
    defaultVariantId: 'var-1',
    defaultVariantName: 'Hộp 100g',
    priceMinor: 289000,
    originalPriceMinor: 320000,
    currencyCode: 'VND',
    soldCount: 1450,
    ratingAverage: 4.9,
    ratingCount: 320,
    thumbnail: {
      url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3',
      altText: 'Trà Shan Tuyết',
    },
    origin: {
      provinceCode: 'YB',
      provinceName: 'Yên Bái',
      regionCode: 'TDMNPB',
      regionName: 'Trung du và Miền núi phía Bắc',
    },
    vendor: {
      id: 'ven-1',
      slug: 'htx-suoi-giang',
      displayName: 'HTX Suối Giàng',
    },
    tags: ['QR Vườn 300 năm'],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });

    const fetchMock = vi.fn((url: string) => {
      const u = url;

      if (u.includes('/api/v1/products/facets')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                stars: [{ value: 4, count: 7 }],
                provinces: [{ code: 'YB', count: 9 }],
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
              meta: {
                page: 1,
                limit: 12,
                total: 1,
                totalPages: 1,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/categories')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 'cat-1', slug: 'tra-ca-phe', name: 'Trà & Cà Phê' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/provinces')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 'prov-1', code: 'YB', name: 'Yên Bái', regionId: 'reg-1' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/regions')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: [{ id: 'reg-1', code: 'TDMNPB', name: 'Trung du & MN Phía Bắc' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/cart/items')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                id: 'cart-1',
                totalDistinctItems: 1,
                selectedItemCount: 1,
                selectedTotalQuantity: 1,
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/cart/count')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { totalDistinctItems: 1, totalQuantity: 1 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }

      if (u.includes('/api/v1/browsing-sessions')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: { id: 'session-1', expiresAt: '2026-11-21T18:00:00.000Z' },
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
  });

  const renderWithProviders = (initialRoute = '/search?q=Trà+Shan+Tuyết') => {
    return render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={[initialRoute]}>
            <Routes>
              <Route path="/search" element={<SearchResultsPage />} />
              <Route path="/catalog" element={<SearchResultsPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>,
    );
  };

  it('renders search hero bar and search query in results count', async () => {
    renderWithProviders('/search?q=Trà+Shan+Tuyết');

    expect(await screen.findByText('Trà Shan Tuyết Cổ Thụ Suối Giàng 100g')).toBeInTheDocument();
    expect(screen.getByText('Kết quả:')).toBeInTheDocument();
    expect(screen.getAllByText(/Trà Shan Tuyết/).length).toBeGreaterThan(0);
  });

  it('displays OCOP badge and product card details correctly', async () => {
    renderWithProviders('/search?q=Trà+Shan+Tuyết');

    expect(await screen.findByText('Trà Shan Tuyết Cổ Thụ Suối Giàng 100g')).toBeInTheDocument();
    expect(screen.getAllByText('OCOP 5 Sao').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Yên Bái').length).toBeGreaterThan(0);
    expect(screen.getByText(/289\.000/)).toBeInTheDocument();
    expect(screen.getByText(/320\.000/)).toBeInTheDocument();
    expect(screen.getByText('HTX Suối Giàng')).toBeInTheDocument();
  });

  it('renders sidebar filters with star rating and province options', async () => {
    renderWithProviders('/search?q=Trà+Shan+Tuyết');

    expect(await screen.findByText('Hạng Sao OCOP')).toBeInTheDocument();
    expect(screen.getByText('Khoảng Giá (VNĐ)')).toBeInTheDocument();
    expect(screen.getByText('Vùng Miền & Xuất Xứ')).toBeInTheDocument();
    expect(screen.getByText('OCOP 5 Sao')).toBeInTheDocument();
  });

  it('shows facet counts from the API, with 0 for a value the API does not list', async () => {
    renderWithProviders('/search?q=Trà+Shan+Tuyết');

    const fourStar = (await screen.findByText('OCOP 4 Sao')).closest('label');
    const fiveStar = screen.getByText('OCOP 5 Sao').closest('label');
    // "Yên Bái" also appears outside the filter; take the province checkbox row.
    const yenBai = (await screen.findAllByText('Yên Bái'))
      .map((el) => el.closest('label'))
      .find((label) => label !== null);

    await waitFor(() => {
      expect(fourStar).toHaveTextContent(/7$/);
    });
    expect(fiveStar).toHaveTextContent(/0$/);
    expect(yenBai).toHaveTextContent(/9$/);
  });

  it('triggers add to cart mutation when clicking add to cart button', async () => {
    renderWithProviders('/search?q=Trà+Shan+Tuyết');

    const addToCartBtn = await screen.findByRole('button', { name: /Thêm vào giỏ/i });
    expect(addToCartBtn).toBeInTheDocument();

    fireEvent.click(addToCartBtn);

    expect(
      await screen.findByText(
        /Đã thêm "Trà Shan Tuyết Cổ Thụ Suối Giàng 100g" vào giỏ hàng thành công!/i,
      ),
    ).toBeInTheDocument();
  });
});
