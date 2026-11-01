import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminProductsPage } from '@/features/admin-products';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * Lane admin-moderation, step 1b: `/admin/products` rebuilt on Figma
 * `396:17922` (DR-0042 §2). What is checked here: the Figma columns in Figma's
 * order with the three values the list DTO gained (packaging, box size,
 * submission date), the date column changing meaning off the queue, and the
 * "Từ chối sản phẩm" dialog sending the ticked reasons and the note to
 * `POST …/rejection` (step 4.5a, Q37) rather than to `DELETE …/publication`.
 */

interface Row {
  id: string;
  name: string;
  status: string;
  packagingSpec: string | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  submittedAt: string | null;
}

function makeRow(overrides: Partial<Row> = {}): Row {
  return {
    id: 'product-1',
    name: 'Chè Shan Tuyết Mộc Châu',
    status: 'PENDING_REVIEW',
    packagingSpec: 'Hộp 500g',
    lengthCm: 20,
    widthCm: 15,
    heightCm: 10,
    submittedAt: '2026-09-25T02:00:00.000Z',
    ...overrides,
  };
}

function envelope(rows: readonly Row[]) {
  return {
    data: rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: `slug-${row.id}`,
      vendorId: 'c0ffee12-3456-7890-abcd-ef0123456789',
      vendorName: 'HTX Chè Mộc Châu',
      categoryName: 'Chè',
      priceMinor: 250_000,
      stockQuantity: 12,
      starRating: 4,
      status: row.status,
      isFeatured: false,
      packagingSpec: row.packagingSpec,
      lengthCm: row.lengthCm,
      widthCm: row.widthCm,
      heightCm: row.heightCm,
      submittedAt: row.submittedAt,
      createdAt: '2026-08-01T00:00:00.000Z',
      updatedAt: '2026-10-01T00:00:00.000Z',
    })),
    meta: { page: 1, limit: 20, total: rows.length, totalPages: rows.length === 0 ? 0 : 1 },
  };
}

/** The minimum `toAdminProductDetail` reads: three arrays to map. */
const detailBody = {
  id: 'product-1',
  name: 'Chè Shan Tuyết Mộc Châu',
  status: 'DRAFT',
  summary: null,
  description: null,
  publishedAt: null,
  variants: [],
  images: [],
  certifications: [],
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function problem(status: number): Response {
  return new Response(
    JSON.stringify({ status, title: 'Error', detail: 'Nổ', code: 'ERROR', traceId: 't' }),
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

interface MockOptions {
  rows?: readonly Row[];
  listFails?: boolean;
  listHangs?: boolean;
}

function mockApi(options: MockOptions = {}) {
  const rows = options.rows ?? [makeRow()];

  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = new URL(url, 'http://localhost').pathname;

    if (path.endsWith('/publication') || path.endsWith('/rejection')) {
      // The body of either move is the product detail, normalised on arrival;
      // the page then invalidates and refetches the list.
      return json({ data: detailBody });
    }
    if (path.endsWith('/admin/products')) {
      if (options.listHangs === true) return new Promise<Response>(() => undefined);
      if (options.listFails === true) return problem(500);
      return json(envelope(rows));
    }
    if (method === 'GET' && path.includes('/admin/products/')) {
      // The dialog's thumbnail read; a failure must leave the dialog usable.
      return problem(404);
    }
    throw new Error(`Unmocked ${method} ${url}`);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock };
}

function renderPage(route = '/admin/products') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>
            <AdminProductsPage />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** The JSON a request carried; `{}` when it carried none. */
function jsonBody(init: RequestInit | undefined): unknown {
  return typeof init?.body === 'string' ? JSON.parse(init.body) : {};
}

function rejectionCalls(fetchMock: ReturnType<typeof mockApi>['fetchMock']) {
  return fetchMock.mock.calls
    .filter(([url]) => url.includes('/rejection'))
    .map(([url, init]) => ({ url, method: (init?.method ?? 'GET').toUpperCase(), init }));
}

function publicationCalls(fetchMock: ReturnType<typeof mockApi>['fetchMock']) {
  return fetchMock.mock.calls
    .filter(([url]) => url.includes('/publication'))
    .map(([url, init]) => ({ url, method: (init?.method ?? 'GET').toUpperCase(), init }));
}

describe('admin-moderation — /admin/products on Figma 396:17922', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    setTokenProvider(() => 'token');
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'token',
      user: makeUser({ id: 'admin-1', role: 'PLATFORM_ADMIN' }),
      sessionContext: makeSessionContext(),
    });
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('titles the page and leads with the Figma columns in Figma order', async () => {
    mockApi();
    renderPage();

    expect(screen.getByRole('heading', { name: 'Quản lý danh mục sản phẩm' })).toBeInTheDocument();
    await screen.findByText('Chè Shan Tuyết Mộc Châu');

    const headers = screen.getAllByRole('columnheader').map((cell) => cell.textContent.trim());
    const figma = [
      'Tên sản phẩm',
      'HTX đăng bán',
      'Hạng sao',
      'Quy cách',
      'Kích thước',
      'Ngày đăng',
    ];
    expect(headers.slice(0, figma.length)).toEqual(figma);
    expect(headers.at(-1)).toBe('Thao tác');
  });

  it('prints packaging, box size and the submission date of a queued product', async () => {
    mockApi();
    renderPage();
    await screen.findByText('Chè Shan Tuyết Mộc Châu');

    expect(screen.getByText('HTX Chè Mộc Châu')).toBeInTheDocument();
    expect(screen.getByText('Hộp 500g')).toBeInTheDocument();
    expect(screen.getByText('20 × 15 × 10 cm')).toBeInTheDocument();
    expect(
      screen.getByText(new Date('2026-09-25T02:00:00.000Z').toLocaleDateString('vi')),
    ).toBeInTheDocument();
  });

  it('labels the date "Ngày tạo" and prints createdAt off the queue', async () => {
    mockApi({ rows: [makeRow({ status: 'PUBLISHED' })] });
    renderPage('/admin/products?tab=all');
    await screen.findByText('Chè Shan Tuyết Mộc Châu');

    expect(screen.getByRole('columnheader', { name: 'Ngày tạo' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Ngày đăng' })).not.toBeInTheDocument();
    expect(
      screen.getByText(new Date('2026-08-01T00:00:00.000Z').toLocaleDateString('vi')),
    ).toBeInTheDocument();
  });

  it('shows skeleton rows while loading', () => {
    mockApi({ listHangs: true });
    renderPage();

    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
  });

  it('says the queue is empty with a way to the whole catalogue', async () => {
    mockApi({ rows: [] });
    renderPage();

    expect(await screen.findByText('Không có sản phẩm nào khớp bộ lọc')).toBeInTheDocument();
  });

  it('offers a retry when the list fails', async () => {
    mockApi({ listFails: true });
    renderPage();

    expect(await screen.findByText('Không tải được danh sách sản phẩm')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });

  it('approves through POST …/publication after the confirmation', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('Chè Shan Tuyết Mộc Châu');

    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt' }));
    const dialog = await screen.findByRole('dialog', { name: 'Phê duyệt sản phẩm?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Phê duyệt' }));

    await waitFor(() => {
      expect(publicationCalls(fetchMock)).toHaveLength(1);
    });
    const [call] = publicationCalls(fetchMock);
    expect(call?.url).toContain('/admin/products/product-1/publication');
    expect(call?.method).toBe('POST');
    expect(await screen.findByText('Đã phê duyệt sản phẩm.')).toBeInTheDocument();
  });

  it('rejects through POST …/rejection with the ticked codes and the note', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('Chè Shan Tuyết Mộc Châu');

    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
    const dialog = await screen.findByRole('dialog', { name: 'Từ chối sản phẩm' });

    // The pre-Q37 disclaimer is gone: the reasons are stored now.
    expect(within(dialog).queryByText(/chưa được lưu/)).not.toBeInTheDocument();

    // No reason ticked: refused locally, nothing sent.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận Từ chối' }));
    expect(await within(dialog).findByText('Chọn ít nhất một lý do từ chối.')).toBeInTheDocument();
    expect(rejectionCalls(fetchMock)).toHaveLength(0);

    fireEvent.click(within(dialog).getByLabelText('Thiếu thông tin kích thước đóng gói (DxRxC)'));
    fireEvent.click(within(dialog).getByLabelText('Chứng nhận OCOP đã hết hạn hoặc không hợp lệ'));
    fireEvent.change(within(dialog).getByLabelText('Ghi chú bổ sung cho HTX (tùy chọn)'), {
      target: { value: '  Bổ sung kích thước hộp.  ' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận Từ chối' }));

    await waitFor(() => {
      expect(rejectionCalls(fetchMock)).toHaveLength(1);
    });
    const [call] = rejectionCalls(fetchMock);
    expect(call?.url).toContain('/admin/products/product-1/rejection');
    expect(call?.method).toBe('POST');
    expect(jsonBody(call?.init)).toEqual({
      reasonCodes: ['MISSING_DIMENSIONS', 'CERTIFICATION_INVALID'],
      note: 'Bổ sung kích thước hộp.',
    });
    // Rejecting is its own move, never the unpublish request.
    expect(publicationCalls(fetchMock)).toHaveLength(0);
    // The success path, not the refusal band: the toast names the outcome.
    expect(
      await screen.findByText('Đã từ chối sản phẩm, sản phẩm trở về bản nháp.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Từ chối sản phẩm' })).not.toBeInTheDocument();
  });

  it('omits the note when the reviewer leaves it blank', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('Chè Shan Tuyết Mộc Châu');

    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
    const dialog = await screen.findByRole('dialog', { name: 'Từ chối sản phẩm' });
    fireEvent.click(
      within(dialog).getByLabelText('Hình ảnh sản phẩm không rõ ràng hoặc không đúng thực tế'),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận Từ chối' }));

    await waitFor(() => {
      expect(rejectionCalls(fetchMock)).toHaveLength(1);
    });
    const [call] = rejectionCalls(fetchMock);
    expect(jsonBody(call?.init)).toEqual({ reasonCodes: ['IMAGES_UNCLEAR'] });
  });

  it('keeps "Khoá / Gỡ hiển thị" for a product on sale instead of "Từ chối"', async () => {
    mockApi({ rows: [makeRow({ status: 'PUBLISHED' })] });
    renderPage('/admin/products?tab=published');
    await screen.findByText('Chè Shan Tuyết Mộc Châu');

    expect(screen.getByRole('button', { name: 'Khoá / Gỡ hiển thị' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Từ chối' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Phê duyệt' })).toBeDisabled();
  });

  it('disables "Từ chối" on a draft, which has nothing to refuse', async () => {
    mockApi({ rows: [makeRow({ status: 'DRAFT' })] });
    renderPage('/admin/products?tab=draft');
    await screen.findByText('Chè Shan Tuyết Mộc Châu');

    expect(screen.getByRole('button', { name: 'Từ chối' })).toBeDisabled();
  });
});
