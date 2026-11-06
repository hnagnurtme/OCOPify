import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminStorefrontPage } from '@/features/admin-storefront';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * "Phân khu Nổi bật" (`449:23138`, Q39). Checked here: the table draws the six
 * Figma columns with the unit of each display type, the arrows send the whole
 * new order to `PUT admin/home-sections/order`, hide / show / delete go through
 * their confirm dialogs to the publication sub-resource and the section itself,
 * and a carousel is created and then given the products picked from
 * `GET admin/products`.
 */

interface SectionFixture {
  id: string;
  title: string;
  displayType: 'CAROUSEL' | 'FLASH_SALE' | 'BRAND_LIST';
  maxItems: number;
  isPublished: boolean;
  products?: { id: string; name: string }[];
}

function sectionRow(section: SectionFixture, index: number): Record<string, unknown> {
  return {
    id: section.id,
    title: section.title,
    displayType: section.displayType,
    maxItems: section.maxItems,
    selectionMode: 'MANUAL',
    sortOrder: index,
    isPublished: section.isPublished,
    products: (section.products ?? []).map((product) => ({
      ...product,
      slug: product.id,
      status: 'PUBLISHED',
      isPublic: true,
    })),
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

const FLASH: SectionFixture = {
  id: 'section-flash',
  title: 'Săn Sale Giá Sốc',
  displayType: 'FLASH_SALE',
  maxItems: 15,
  isPublished: true,
};
const BRANDS: SectionFixture = {
  id: 'section-brands',
  title: 'HTX Tiêu Biểu',
  displayType: 'BRAND_LIST',
  maxItems: 8,
  isPublished: false,
};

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

interface Call {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
}

interface MockOptions {
  sections?: SectionFixture[];
  publishFails?: string;
}

function mockApi(options: MockOptions = {}) {
  const sections = [...(options.sections ?? [FLASH, BRANDS])];
  const calls: Call[] = [];

  function respond(input: string, init?: RequestInit): Response {
    const method = (init?.method ?? 'GET').toUpperCase();
    const url = new URL(input, 'http://localhost');
    const path = url.pathname;
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, search: url.searchParams, body });

    if (path.endsWith('/admin/home-sections') && method === 'GET') {
      return json({ data: sections.map(sectionRow) });
    }
    if (path.endsWith('/admin/home-sections') && method === 'POST') {
      const created: SectionFixture = {
        id: 'section-new',
        title: 'Gợi ý cho bạn',
        displayType: 'CAROUSEL',
        maxItems: 10,
        isPublished: false,
      };
      return json({ data: sectionRow(created, sections.length) }, 201);
    }
    if (path.endsWith('/admin/home-sections/order') && method === 'PUT') {
      const ids = (body as { sectionIds: string[] }).sectionIds;
      const reordered = ids.flatMap((id) => sections.filter((section) => section.id === id));
      return json({ data: reordered.map(sectionRow) });
    }
    const products = /\/admin\/home-sections\/([^/]+)\/products$/.exec(path);
    if (products !== null && method === 'PUT') {
      return json({
        data: sectionRow(
          {
            id: products[1] ?? '',
            title: 'x',
            displayType: 'CAROUSEL',
            maxItems: 10,
            isPublished: false,
          },
          0,
        ),
      });
    }
    const publication = /\/admin\/home-sections\/([^/]+)\/publication$/.exec(path);
    if (publication !== null) {
      if (options.publishFails !== undefined) return problemJson(409, options.publishFails);
      const section = sections.find((candidate) => candidate.id === publication[1]) ?? FLASH;
      return json({ data: sectionRow(section, 0) });
    }
    if (/\/admin\/home-sections\/[^/]+$/.test(path) && method === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    if (path.endsWith('/admin/products') && method === 'GET') {
      return json({
        data: [
          {
            id: 'product-1',
            name: 'Trà Shan Tuyết',
            slug: 'tra',
            vendorId: 'v',
            vendorName: 'HTX Suối Giàng',
            categoryName: null,
            priceMinor: 100000,
            stockQuantity: 5,
            starRating: 5,
            status: 'PUBLISHED',
            isFeatured: false,
            packagingSpec: null,
            lengthCm: null,
            widthCm: null,
            heightCm: null,
            submittedAt: null,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
      });
    }

    throw new Error(`Unmocked ${method} ${path}`);
  }

  const fetchMock = vi.fn((input: string, init?: RequestInit) =>
    Promise.resolve().then(() => respond(input, init)),
  );
  vi.stubGlobal('fetch', fetchMock);
  return { calls };
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/admin/storefront?tab=sections']}>
        <AbilityProvider>
          <ToastProvider>
            <AdminStorefrontPage />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function find(calls: readonly Call[], method: string, pattern: RegExp): Call | undefined {
  return calls.find((call) => call.method === method && pattern.test(call.path));
}

beforeEach(() => {
  resetHttpClientForTests();
  setTokenProvider(() => 'token');
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 'token',
    user: makeUser({ id: 'admin-1', role: 'PLATFORM_ADMIN' }),
    sessionContext: makeSessionContext(),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AdminStorefrontPage — sections tab', () => {
  it('draws the Figma columns with the unit of each display type', async () => {
    mockApi();
    renderPage();

    expect(await screen.findByText('Săn Sale Giá Sốc')).toBeInTheDocument();
    for (const header of ['Tên phân khu', 'Kiểu hiển thị', 'Số lượng SP', 'Thứ tự', 'Trạng thái']) {
      expect(screen.getAllByText(header).length).toBeGreaterThan(0);
    }
    expect(screen.getByText('Flash Sale (Đếm ngược)')).toBeInTheDocument();
    expect(screen.getByText('15 sản phẩm')).toBeInTheDocument();
    expect(screen.getByText('8 thương hiệu')).toBeInTheDocument();
    expect(screen.getByText('Đang hiển thị')).toBeInTheDocument();
    expect(screen.getByText('Đã ẩn')).toBeInTheDocument();
  });

  it('says there is no section yet', async () => {
    mockApi({ sections: [] });
    renderPage();

    expect(await screen.findByText('Chưa có phân khu nào')).toBeInTheDocument();
  });

  it('moves a section down by sending the whole new order', async () => {
    const { calls } = mockApi();
    renderPage();

    await screen.findByText('Săn Sale Giá Sốc');
    expect(screen.getByRole('button', { name: 'Đưa "Săn Sale Giá Sốc" lên trên' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Đưa "HTX Tiêu Biểu" xuống dưới' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Đưa "Săn Sale Giá Sốc" xuống dưới' }));

    await waitFor(() => {
      expect(find(calls, 'PUT', /\/admin\/home-sections\/order$/)?.body).toEqual({
        sectionIds: ['section-brands', 'section-flash'],
      });
    });
  });

  it('hides a shown section through DELETE …/publication after the confirm dialog', async () => {
    const { calls } = mockApi();
    renderPage();

    await screen.findByText('Săn Sale Giá Sốc');
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn' }));

    const dialog = await screen.findByRole('dialog', { name: 'Ẩn Phân khu' });
    expect(
      within(dialog).getByText(
        'Bạn có chắc chắn muốn ẩn phân khu "Săn Sale Giá Sốc"? Phân khu này sẽ không hiển thị cho người dùng.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ẩn phân khu' }));

    await waitFor(() => {
      expect(
        find(calls, 'DELETE', /\/admin\/home-sections\/section-flash\/publication$/),
      ).toBeDefined();
    });
  });

  it('shows a hidden section through POST …/publication and prints a refusal verbatim', async () => {
    const { calls } = mockApi({ publishFails: 'Phân khu không còn tồn tại.' });
    renderPage();

    await screen.findByText('HTX Tiêu Biểu');
    fireEvent.click(screen.getByRole('button', { name: 'Hiển thị' }));
    const dialog = await screen.findByRole('dialog', { name: 'Hiển thị Phân khu' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hiển thị phân khu' }));

    expect(await screen.findByText('Phân khu không còn tồn tại.')).toBeInTheDocument();
    expect(
      find(calls, 'POST', /\/admin\/home-sections\/section-brands\/publication$/),
    ).toBeDefined();
  });

  it('deletes a section through DELETE admin/home-sections/:id', async () => {
    const { calls } = mockApi();
    renderPage();

    await screen.findByText('Săn Sale Giá Sốc');
    fireEvent.click(screen.getAllByRole('button', { name: 'Xóa' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Xóa Phân khu' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xóa phân khu' }));

    await waitFor(() => {
      expect(find(calls, 'DELETE', /\/admin\/home-sections\/section-flash$/)).toBeDefined();
    });
  });

  it('refuses to create without a name and sends nothing', async () => {
    const { calls } = mockApi();
    renderPage();

    await screen.findByText('Săn Sale Giá Sốc');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Phân khu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm Phân khu mới' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    expect(await within(dialog).findByText('Nhập tên phân khu.')).toBeInTheDocument();
    expect(find(calls, 'POST', /\/admin\/home-sections$/)).toBeUndefined();
  });

  it('creates a carousel, then sets the products picked from the search', async () => {
    const { calls } = mockApi();
    renderPage();

    await screen.findByText('Săn Sale Giá Sốc');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Phân khu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm Phân khu mới' });

    fireEvent.change(within(dialog).getByLabelText(/Tên phân khu/), {
      target: { value: 'Gợi ý cho bạn' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Số lượng SP tối đa/), {
      target: { value: '10' },
    });
    fireEvent.change(within(dialog).getByLabelText('Tìm sản phẩm'), {
      target: { value: 'trà' },
    });
    fireEvent.click(
      await within(dialog).findByRole(
        'button',
        { name: 'Thêm Trà Shan Tuyết vào phân khu' },
        { timeout: 2000 },
      ),
    );
    expect(
      within(dialog).getByText('Đã chọn 1 sản phẩm, theo thứ tự hiển thị'),
    ).toBeInTheDocument();
    expect(find(calls, 'GET', /\/admin\/products$/)?.search.get('status')).toBe('PUBLISHED');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(find(calls, 'PUT', /\/admin\/home-sections\/section-new\/products$/)?.body).toEqual({
        productIds: ['product-1'],
      });
    });
    expect(find(calls, 'POST', /\/admin\/home-sections$/)?.body).toEqual({
      title: 'Gợi ý cho bạn',
      displayType: 'CAROUSEL',
      maxItems: 10,
      selectionMode: 'MANUAL',
    });
  });

  it('explains that a flash sale block has nothing to pick', async () => {
    mockApi();
    renderPage();

    await screen.findByText('Săn Sale Giá Sốc');
    fireEvent.click(screen.getByRole('button', { name: 'Thêm Phân khu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm Phân khu mới' });
    fireEvent.change(within(dialog).getByLabelText(/Kiểu hiển thị/), {
      target: { value: 'FLASH_SALE' },
    });

    expect(
      await within(dialog).findByText(/hiện sản phẩm của chương trình Flash Sale đang chạy/),
    ).toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Tìm sản phẩm')).toBeNull();
  });
});
