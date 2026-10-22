import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VendorProductsPage } from '@/features/vendor-catalog';
import { resetHttpClientForTests } from '@/lib/http/client';

import {
  emptyCertifications,
  json,
  jsonBody,
  listEnvelope,
  makeProduct,
  makeVariant,
  problemJson,
  renderWithProviders,
  signInAsVendorOwner,
  type ProductFixture,
} from './vendor-catalog-fixtures';

/*
 * The catalogue list. Three things are checked here that nothing else can
 * check: that the six `DataTable` states are all reachable, that `empty` and
 * `no-results` really say different things, and that a batch of stock edits
 * fails one row at a time instead of all at once.
 */

interface MockOptions {
  products?: readonly ProductFixture[];
  /** Variant ids whose `PATCH .../stock` answers 409. */
  failingVariantIds?: readonly string[];
  /** Fails the list request, for the `error` state. */
  listFails?: boolean;
  /** Never resolves the list request, for the `loading` state. */
  listHangs?: boolean;
}

function mockApi(options: MockOptions = {}) {
  const products = [...(options.products ?? [makeProduct()])];
  const failing = new Set(options.failingVariantIds ?? []);

  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.includes('/vendor/product-variants/') && url.endsWith('/stock')) {
      const variantId = url.split('/vendor/product-variants/')[1]?.replace('/stock', '') ?? '';
      if (failing.has(variantId)) {
        return problemJson(409, 'Biến thể mặc định không tắt được khi sản phẩm đang bán');
      }

      const body = jsonBody(init) as unknown as { stockQuantity: number; isActive: boolean };
      // The list the next refetch reads has to move too, or a saved row is
      // indistinguishable from a reverted one.
      for (const product of products) {
        if (product.defaultVariant?.id === variantId) {
          product.defaultVariant = {
            ...product.defaultVariant,
            stockQuantity: body.stockQuantity,
            isActive: body.isActive,
          };
        }
      }
      return json({ data: {} });
    }

    if (url.includes('/vendor/product-certifications')) return json(emptyCertifications());
    if (url.includes('/api/v1/categories')) return json({ data: [] });

    if (url.includes('/vendor/products')) {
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
  return { fetchMock, products };
}

describe('VendorProductsPage — six table states', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows skeleton rows while the first page is in flight (loading)', () => {
    mockApi({ listHangs: true });
    renderWithProviders(<VendorProductsPage />);

    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Trà xanh Shan Tuyết cổ thụ')).not.toBeInTheDocument();
  });

  it('renders the rows once they arrive (ready)', async () => {
    mockApi();
    renderWithProviders(<VendorProductsPage />);

    expect(await screen.findByText('Trà xanh Shan Tuyết cổ thụ')).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'false');
  });

  it('keeps the rows on screen while a filter change refetches (reloading)', async () => {
    mockApi();
    renderWithProviders(<VendorProductsPage />);
    await screen.findByText('Trà xanh Shan Tuyết cổ thụ');

    fireEvent.click(screen.getByRole('tab', { name: /Đang bán/ }));

    // The whole point of `keepPreviousData`: the previous page stays readable
    // and is merely marked stale, instead of the table blanking.
    expect(screen.getByText('Trà xanh Shan Tuyết cổ thụ')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'false');
    });
  });

  it('invites the first product when the shop has none (empty)', async () => {
    mockApi({ products: [] });
    renderWithProviders(<VendorProductsPage />);

    expect(await screen.findByText('Bạn chưa có sản phẩm nào')).toBeInTheDocument();
    expect(screen.queryByText('Không có sản phẩm nào khớp bộ lọc')).not.toBeInTheDocument();
  });

  /*
   * The distinction `plan/02-vendor-catalog.md` §5.2 insists on: a shop with 48
   * products that reads "Bạn chưa có sản phẩm nào" concludes its data is gone.
   */
  it('invites clearing the filter when the shop has products but none match (no-results)', async () => {
    mockApi({ products: [makeProduct({ status: 'DRAFT' })] });
    renderWithProviders(<VendorProductsPage />, '/vendor/products?tab=selling');

    expect(await screen.findByText('Không có sản phẩm nào khớp bộ lọc')).toBeInTheDocument();
    expect(screen.queryByText('Bạn chưa có sản phẩm nào')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xoá bộ lọc' })).toBeInTheDocument();
  });

  it('offers a retry when the request fails (error)', async () => {
    mockApi({ listFails: true });
    renderWithProviders(<VendorProductsPage />);

    expect(await screen.findByText('Không tải được danh sách sản phẩm')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });
});

describe('VendorProductsPage — the row as Figma draws it', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows the photo of a product that has one, and an empty square otherwise', async () => {
    mockApi({
      products: [
        makeProduct({ primaryImageUrl: 'https://cdn.test/tra.jpg' }),
        makeProduct({ id: 'product-2', name: 'Mật ong rừng', slug: 'mat-ong-rung' }),
      ],
    });
    renderWithProviders(<VendorProductsPage />);

    await screen.findByText('Trà xanh Shan Tuyết cổ thụ');

    const images = screen.getAllByRole('presentation', { hidden: true });
    expect(images.some((node) => node.getAttribute('src') === 'https://cdn.test/tra.jpg')).toBe(
      true,
    );
    // The row without a photo keeps its square, so the column does not jump.
    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it("sends the row's pencil to the full edit page, not to an overlay", async () => {
    mockApi();
    renderWithProviders(<VendorProductsPage />);

    const edit = await screen.findByRole('link', {
      name: 'Chỉnh sửa Trà xanh Shan Tuyết cổ thụ',
    });
    expect(edit).toHaveAttribute('href', '/vendor/products/product-1/edit');
  });
});

describe('VendorProductsPage — the URL is the state', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('reads the tab and the search term back out of the URL', async () => {
    const { fetchMock } = mockApi({ products: [makeProduct({ status: 'PENDING_REVIEW' })] });
    renderWithProviders(<VendorProductsPage />, '/vendor/products?tab=pending&q=Trà');

    expect(await screen.findByText('Trà xanh Shan Tuyết cổ thụ')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Chờ duyệt' })).toHaveAttribute('aria-selected', 'true');

    const listCall = fetchMock.mock.calls.find((call) => call[0].includes('/vendor/products?'));
    expect(String(listCall?.[0])).toContain('status=PENDING_REVIEW');
    expect(String(listCall?.[0])).toContain('search=Tr');
  });

  it('writes the tab and the certificate filter into the URL', async () => {
    mockApi();
    renderWithProviders(<VendorProductsPage />);
    await screen.findByText('Trà xanh Shan Tuyết cổ thụ');

    fireEvent.click(screen.getByRole('tab', { name: 'Chờ duyệt' }));
    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('tab=pending');
    });

    fireEvent.change(screen.getByLabelText('Chứng nhận OCOP'), { target: { value: 'EXPIRING' } });
    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('cert=EXPIRING');
    });
  });
});

describe('VendorProductsPage — batch stock editing', () => {
  /*
   * Built fresh per test: the mock's `PATCH .../stock` handler writes back into
   * the fixture so a refetch sees the saved number, which means a shared array
   * would carry one test's edits into the next.
   */
  const twoProducts = (): ProductFixture[] => [
    makeProduct(),
    makeProduct({
      id: 'product-2',
      name: 'Mật ong hoa rừng Tây Bắc',
      defaultVariant: makeVariant({ id: 'variant-2', sku: 'OCOP-MO-500', stockQuantity: 36 }),
    }),
  ];

  beforeEach(() => {
    resetHttpClientForTests();
    signInAsVendorOwner();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('sends one PATCH per edited variant when "Lưu 2 thay đổi" is pressed', async () => {
    const { fetchMock } = mockApi({ products: twoProducts() });
    renderWithProviders(<VendorProductsPage />);
    await screen.findByText('Trà xanh Shan Tuyết cổ thụ');

    fireEvent.change(screen.getByLabelText('Tồn kho của Trà xanh Shan Tuyết cổ thụ'), {
      target: { value: '200' },
    });
    fireEvent.change(screen.getByLabelText('Tồn kho của Mật ong hoa rừng Tây Bắc'), {
      target: { value: '40' },
    });

    const save = await screen.findByRole('button', { name: 'Lưu 2 thay đổi' });
    fireEvent.click(save);

    await waitFor(() => {
      const stockCalls = fetchMock.mock.calls.filter((call) => call[0].endsWith('/stock'));
      expect(stockCalls).toHaveLength(2);
    });

    const stockCalls = fetchMock.mock.calls.filter((call) => call[0].endsWith('/stock'));
    expect(stockCalls.every((call) => call[1]?.method === 'PATCH')).toBe(true);
    expect(String(stockCalls[0]?.[0])).toContain('/vendor/product-variants/variant-1/stock');
    expect(String(stockCalls[1]?.[0])).toContain('/vendor/product-variants/variant-2/stock');
  });

  /*
   * `Promise.allSettled`, not `Promise.all`. A cooperative that edited two rows
   * and hit one 409 must keep the row that failed *and* the row that landed —
   * losing both is the behaviour §5.3 names as worse than the error itself.
   */
  it('keeps the failed row edited and still saves the other one', async () => {
    mockApi({ products: twoProducts(), failingVariantIds: ['variant-1'] });
    renderWithProviders(<VendorProductsPage />);
    await screen.findByText('Trà xanh Shan Tuyết cổ thụ');

    fireEvent.change(screen.getByLabelText('Tồn kho của Trà xanh Shan Tuyết cổ thụ'), {
      target: { value: '200' },
    });
    fireEvent.change(screen.getByLabelText('Tồn kho của Mật ong hoa rừng Tây Bắc'), {
      target: { value: '40' },
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Lưu 2 thay đổi' }));

    // One row is still pending, so the counter drops to one rather than to zero.
    expect(await screen.findByRole('button', { name: 'Lưu 1 thay đổi' })).toBeInTheDocument();

    const failed = screen.getByLabelText('Tồn kho của Trà xanh Shan Tuyết cổ thụ');
    expect(failed).toHaveValue(200);

    await waitFor(() => {
      expect(screen.getByLabelText('Tồn kho của Mật ong hoa rừng Tây Bắc')).toHaveValue(40);
    });
    // And the saved row is no longer marked unsaved.
    const savedRow = screen.getByLabelText('Tồn kho của Mật ong hoa rừng Tây Bắc').closest('td');
    expect(within(savedRow!).queryByText('Chưa lưu')).not.toBeInTheDocument();
  });

  it('drops the whole batch when "Hoàn tác" is pressed', async () => {
    const { fetchMock } = mockApi({ products: twoProducts() });
    renderWithProviders(<VendorProductsPage />);
    await screen.findByText('Trà xanh Shan Tuyết cổ thụ');

    fireEvent.change(screen.getByLabelText('Tồn kho của Trà xanh Shan Tuyết cổ thụ'), {
      target: { value: '200' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Hoàn tác' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Lưu \d+ thay đổi/ })).not.toBeInTheDocument();
    });
    expect(fetchMock.mock.calls.filter((call) => call[0].endsWith('/stock'))).toHaveLength(0);
  });
});
