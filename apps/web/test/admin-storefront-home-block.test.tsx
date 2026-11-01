import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import { HomeSectionsBlock } from '@/features/home';
import { resetHttpClientForTests } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

/*
 * The home-page side of Q39 (plan/09 step 4.8b): `GET home-sections` drives a
 * list of blocks, in the server's order, each drawn with the card its kind
 * already has on the page.
 */

const product = {
  id: 'p-1',
  slug: 'tra-shan-tuyet',
  name: 'Trà Shan Tuyết Cổ Thụ',
  summary: '',
  thumbnail: null,
  origin: null,
  vendor: { id: 'v-1', slug: 'htx', displayName: 'HTX Suối Giàng' },
  ocopStarRating: 5,
  defaultVariantId: 'var-1',
  defaultVariantName: '100g',
  priceMinor: 250000,
  currencyCode: 'VND',
  soldCount: 0,
  ratingAverage: null,
  ratingCount: 0,
};

const vendor = {
  id: 'v-2',
  slug: 'htx-moc-chau',
  displayName: 'HTX Mộc Châu',
  description: '',
  logo: null,
  cover: null,
  location: null,
  publishedProductCount: 7,
  fiveStarProductCount: 0,
  ratingAverage: null,
  ratingCount: 0,
  followerCount: 0,
  chatResponseRate: 95,
  farmerCount: 0,
  totalSoldCount: 0,
};

const flashItem = {
  id: 'entry-1',
  product: { ...product, id: 'p-9', name: 'Mật ong rừng U Minh' },
  variantId: 'var-9',
  variantName: '500ml',
  regularPriceMinor: 200000,
  salePriceMinor: 150000,
  currencyCode: 'VND',
  discountPercent: 25,
};

function section(overrides: Record<string, unknown>): Record<string, unknown> {
  return { products: [], flashSale: null, vendors: [], ...overrides };
}

function mockSections(data: unknown[]): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string) => {
      const path = new URL(input, 'http://localhost').pathname;
      const body = path.endsWith('/home-sections') ? { data } : { data: {} };
      return Promise.resolve(
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }),
  );
}

function renderBlock() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>
          <HomeSectionsBlock />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  resetHttpClientForTests();
  useAuthStore.setState({ status: 'anonymous', accessToken: null, user: null });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('HomeSectionsBlock', () => {
  it('renders each section in the order the server sends, with its own card', async () => {
    mockSections([
      section({
        id: 's-brands',
        title: 'HTX Tiêu Biểu',
        displayType: 'BRAND_LIST',
        sortOrder: 0,
        vendors: [vendor],
      }),
      section({
        id: 's-carousel',
        title: 'Gợi ý cho bạn',
        displayType: 'CAROUSEL',
        sortOrder: 1,
        products: [product],
      }),
      section({
        id: 's-flash',
        title: 'Săn Sale Giá Sốc',
        displayType: 'FLASH_SALE',
        sortOrder: 2,
        flashSale: {
          campaign: {
            id: 'fs-1',
            name: 'Flash Sale',
            slug: 'fs',
            startsAt: new Date(Date.now() - 3_600_000).toISOString(),
            endsAt: new Date(Date.now() + 3_600_000).toISOString(),
            serverTime: new Date().toISOString(),
          },
          items: [flashItem],
        },
      }),
    ]);
    renderBlock();

    const brands = await screen.findByRole('region', { name: 'HTX Tiêu Biểu' });
    expect(within(brands).getByText('HTX Mộc Châu')).toBeInTheDocument();
    expect(within(brands).getByText('7 Sản phẩm OCOP')).toBeInTheDocument();

    const carousel = screen.getByRole('region', { name: 'Gợi ý cho bạn' });
    expect(
      within(carousel).getByRole('list', { name: 'Sản phẩm của Gợi ý cho bạn' }),
    ).toBeInTheDocument();
    expect(within(carousel).getByText('Trà Shan Tuyết Cổ Thụ')).toBeInTheDocument();

    expect(screen.getByText('Săn Sale Giá Sốc')).toBeInTheDocument();
    expect(screen.getByText('Mật ong rừng U Minh')).toBeInTheDocument();
    expect(screen.getByText('-25%')).toBeInTheDocument();

    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['HTX Tiêu Biểu', 'Gợi ý cho bạn', 'Săn Sale Giá Sốc']);
  });

  it('draws nothing when there is no section', async () => {
    mockSections([]);
    renderBlock();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('skips a flash sale section whose payload is not a running campaign', async () => {
    mockSections([
      section({ id: 's-flash', title: 'Săn Sale', displayType: 'FLASH_SALE', sortOrder: 0 }),
      section({
        id: 's-carousel',
        title: 'Gợi ý cho bạn',
        displayType: 'CAROUSEL',
        sortOrder: 1,
        products: [product],
      }),
    ]);
    renderBlock();

    expect(await screen.findByText('Trà Shan Tuyết Cổ Thụ')).toBeInTheDocument();
    expect(screen.queryByText('Săn Sale')).toBeNull();
  });
});
