import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminProductsPage } from '@/features/admin-products';
import { buildAdminProductColumns } from '@/features/admin-products/components/product-table-columns';
import { ADMIN_PRODUCT_SORT_FIELDS } from '@/features/admin-products/types';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import i18n from '@/lib/i18n';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * The platform's review queue. What is checked here and nowhere else: that the
 * queue — not the whole catalogue — is what opens, that the tab survives a
 * reload because it is in the URL, that all six `DataTable` states are
 * reachable with `empty` and `no-results` saying different things, and that no
 * column offers a sort the API would answer with a 422.
 */

interface ProductFixture {
  id: string;
  name: string;
  slug: string;
  status: string;
  vendorName: string | null;
  priceMinor: number | null;
  starRating: number | null;
  isFeatured: boolean;
}

function makeProduct(overrides: Partial<ProductFixture> = {}): ProductFixture {
  return {
    id: 'product-1',
    name: 'Trà xanh Shan Tuyết cổ thụ',
    slug: 'tra-xanh-shan-tuyet-co-thu',
    status: 'PENDING_REVIEW',
    vendorName: 'HTX Trà Suối Giàng',
    priceMinor: 350_000,
    starRating: 5,
    isFeatured: false,
    ...overrides,
  };
}

function listEnvelope(products: readonly ProductFixture[]): Record<string, unknown> {
  return {
    data: products.map((product) => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      vendorId: 'c0ffee12-3456-7890-abcd-ef0123456789',
      vendorName: product.vendorName,
      categoryName: 'Trà',
      priceMinor: product.priceMinor,
      stockQuantity: 128,
      starRating: product.starRating,
      status: product.status,
      isFeatured: product.isFeatured,
      updatedAt: '2026-10-01T00:00:00.000Z',
    })),
    meta: {
      page: 1,
      limit: 20,
      total: products.length,
      totalPages: products.length === 0 ? 0 : 1,
    },
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function problemJson(status: number, detail: string): Response {
  return new Response(
    JSON.stringify({ status, title: 'Error', detail, code: 'ERROR', traceId: 't' }),
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

interface MockOptions {
  products?: readonly ProductFixture[];
  listFails?: boolean;
  listHangs?: boolean;
}

function mockApi(options: MockOptions = {}) {
  const products = [...(options.products ?? [makeProduct()])];

  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.includes('/admin/products')) {
      if (options.listHangs === true) return new Promise<Response>(() => undefined);
      if (options.listFails === true) return problemJson(500, 'Nổ');

      // The tabs are server-side filters, so the mock honours them: a test that
      // filters and gets every row back proves nothing.
      const query = new URL(url, 'http://localhost').searchParams;
      const status = query.get('status');
      const search = query.get('search');
      const filtered = products.filter(
        (product) =>
          (status === null || product.status === status) &&
          (search === null || product.name.toLowerCase().includes(search.toLowerCase())),
      );
      return json(listEnvelope(filtered));
    }

    throw new Error(`Unmocked ${method} ${url}`);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock };
}

/** Prints the current search string, so a test can read the URL it wrote. */
function LocationProbe(): ReactElement {
  const location = useLocation();
  return <output data-testid="search">{location.search}</output>;
}

function signInAsPlatformAdmin(): void {
  setTokenProvider(() => 'token');
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 'token',
    user: makeUser({ id: 'admin-1', role: 'PLATFORM_ADMIN' }),
    sessionContext: makeSessionContext(),
  });
}

function renderPage(route = '/admin/products') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const ui: ReactNode = (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>
            <AdminProductsPage />
            <LocationProbe />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return render(ui);
}

function listUrls(fetchMock: ReturnType<typeof mockApi>['fetchMock']): string[] {
  return fetchMock.mock.calls
    .map((call) => call[0])
    .filter((url) => url.includes('/admin/products?'));
}

describe('AdminProductsPage — the queue is what opens', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsPlatformAdmin();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  /*
   * DR-0016: the review queue is the reason this screen exists, so arriving at
   * it with no parameters must ask the API for `PENDING_REVIEW` and nothing
   * else. A landing tab of "all" would bury today's work under the catalogue.
   */
  it('asks for PENDING_REVIEW on arrival and selects that tab', async () => {
    const { fetchMock } = mockApi();
    renderPage();

    expect(await screen.findByText('Trà xanh Shan Tuyết cổ thụ')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Chờ duyệt' })).toHaveAttribute('aria-selected', 'true');
    expect(listUrls(fetchMock)[0]).toContain('status=PENDING_REVIEW');
  });

  it('reads the tab back out of the URL rather than from component state', async () => {
    const { fetchMock } = mockApi({ products: [makeProduct({ status: 'PUBLISHED' })] });
    renderPage('/admin/products?tab=published');

    expect(await screen.findByText('Trà xanh Shan Tuyết cổ thụ')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Đang bán' })).toHaveAttribute('aria-selected', 'true');
    expect(listUrls(fetchMock)[0]).toContain('status=PUBLISHED');
  });

  it('writes the tab into the URL when one is picked', async () => {
    mockApi();
    renderPage();
    await screen.findByText('Trà xanh Shan Tuyết cổ thụ');

    fireEvent.click(screen.getByRole('tab', { name: 'Lưu kho' }));

    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('tab=archived');
    });
  });

  it('sends the search term to the API, not a client-side filter', async () => {
    const { fetchMock } = mockApi();
    renderPage('/admin/products?tab=all&q=Shan');

    expect(await screen.findByText('Trà xanh Shan Tuyết cổ thụ')).toBeInTheDocument();
    expect(listUrls(fetchMock)[0]).toContain('search=Shan');
  });
});

describe('AdminProductsPage — six table states', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsPlatformAdmin();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows skeleton rows while the first page is in flight (loading)', () => {
    mockApi({ listHangs: true });
    renderPage();

    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Trà xanh Shan Tuyết cổ thụ')).not.toBeInTheDocument();
  });

  it('renders the rows once they arrive (ready)', async () => {
    mockApi();
    renderPage();

    expect(await screen.findByText('Trà xanh Shan Tuyết cổ thụ')).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'false');
  });

  it('keeps the rows on screen while a tab change refetches (reloading)', async () => {
    mockApi();
    renderPage();
    await screen.findByText('Trà xanh Shan Tuyết cổ thụ');

    fireEvent.click(screen.getByRole('tab', { name: 'Tất cả' }));

    // The whole point of `keepPreviousData`: the previous page stays readable
    // and is merely marked stale, instead of the table blanking mid-review.
    expect(screen.getByText('Trà xanh Shan Tuyết cổ thụ')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'false');
    });
  });

  /*
   * `empty` is only reachable from `Tất cả`, which is exactly why that tab
   * exists on a screen whose landing tab is a filter (DR-0018, decision 3).
   */
  it('says the platform has no products at all, on the unfiltered tab (empty)', async () => {
    mockApi({ products: [] });
    renderPage('/admin/products?tab=all');

    expect(await screen.findByText('Sàn chưa có sản phẩm nào')).toBeInTheDocument();
    expect(screen.queryByText('Không có sản phẩm nào khớp bộ lọc')).not.toBeInTheDocument();
  });

  /*
   * And the distinction rule 11 §D8 forbids collapsing: a platform with 80
   * products that reads "Sàn chưa có sản phẩm nào" concludes its data is gone.
   */
  it('offers the whole catalogue when a queue tab is empty (no-results)', async () => {
    mockApi({ products: [makeProduct({ status: 'PUBLISHED' })] });
    renderPage();

    expect(await screen.findByText('Không có sản phẩm nào khớp bộ lọc')).toBeInTheDocument();
    expect(screen.queryByText('Sàn chưa có sản phẩm nào')).not.toBeInTheDocument();

    /*
     * The button says "see every product" and goes to `tab=all`. "Clear the
     * filter" would be a lie here: an empty URL *is* the pending queue, so
     * clearing would leave the same empty table on screen (DR-0018 decision 4).
     */
    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả sản phẩm' }));
    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('tab=all');
    });
  });

  it('offers a retry when the request fails (error)', async () => {
    mockApi({ listFails: true });
    renderPage();

    expect(await screen.findByText('Không tải được danh sách sản phẩm')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });
});

describe('AdminProductsPage — the vendor column and the sort allow-list', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsPlatformAdmin();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  /*
   * A queue spanning every shop answers "whose is this?" first, so the column
   * never prints a bare UUID as though it were a name (DR-0018 decision 6).
   */
  it('names the missing storefront in words, with only the id fragment beside it', async () => {
    mockApi({ products: [makeProduct({ vendorName: null })] });
    renderPage();

    expect(await screen.findByText('Chưa dựng được tên gian hàng')).toBeInTheDocument();
    expect(screen.getByText('c0ffee12')).toBeInTheDocument();
    expect(screen.queryByText('c0ffee12-3456-7890-abcd-ef0123456789')).not.toBeInTheDocument();
  });

  /*
   * `QueryAdminProductsSchema` is `.strict()` and allow-lists five fields. A
   * sortable column whose id is not one of them is a 422 the first time
   * somebody clicks its header, which no type checks (rule 11 §D8).
   */
  it('marks sortable only the columns the API allow-lists for sortBy', () => {
    const columns = buildAdminProductColumns({
      t: i18n.getFixedT('vi', 'adminProducts'),
      language: 'vi',
      linkTo: () => '?',
      onRequestAction: () => undefined,
      pendingId: undefined,
    });

    const sortableIds = columns.filter((column) => column.sortable === true).map((c) => c.id);

    expect(ADMIN_PRODUCT_SORT_FIELDS).toEqual([
      'createdAt',
      'updatedAt',
      'name',
      'stockQuantity',
      'priceMinor',
    ]);
    expect(sortableIds).toEqual(['name', 'priceMinor', 'stockQuantity', 'updatedAt']);
    for (const id of sortableIds) {
      expect(ADMIN_PRODUCT_SORT_FIELDS).toContain(id);
    }
  });

  it('sends the clicked column id as sortBy and records it in the URL', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('Trà xanh Shan Tuyết cổ thụ');

    fireEvent.click(screen.getByRole('button', { name: 'Sắp xếp theo Giá' }));

    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('sort=priceMinor%3Aasc');
    });
    await waitFor(() => {
      expect(listUrls(fetchMock).some((url) => url.includes('sortBy=priceMinor'))).toBe(true);
    });
  });
});
