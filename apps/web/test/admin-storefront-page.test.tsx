import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminStorefrontPage } from '@/features/admin-storefront';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * "Quản lý hiển thị" (plan/09 §3.5). Checked here: the tab lives in the URL,
 * each tab has its loading / empty / error / ready states, and every action
 * reaches the endpoint DR-0042 maps it to — hide and show are the publication
 * sub-resource, delete is the banner itself, and a brand is featured and
 * un-featured through `PATCH admin/vendors/:id/featured`.
 */

interface BannerFixture {
  id: string;
  title: string;
  status: 'DRAFT' | 'PUBLISHED';
  sortOrder: number;
}

function makeBanner(overrides: Partial<BannerFixture> = {}): BannerFixture {
  return {
    id: 'banner-1',
    title: 'Đặc sản OCOP 5 sao Quốc gia',
    status: 'PUBLISHED',
    sortOrder: 1,
    ...overrides,
  };
}

function bannerRow(banner: BannerFixture): Record<string, unknown> {
  return {
    id: banner.id,
    title: banner.title,
    desktopImage: {
      url: 'https://cdn.test/hero.jpg',
      altText: 'hero.jpg',
      width: 1920,
      height: 600,
    },
    placement: 'HOME_HERO',
    startsAt: '2026-01-01T00:00:00.000Z',
    endsAt: null,
    sortOrder: banner.sortOrder,
    status: banner.status,
    publishedAt: banner.status === 'PUBLISHED' ? '2026-01-01T00:00:00.000Z' : null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function bannerDetail(banner: BannerFixture): Record<string, unknown> {
  return {
    ...bannerRow(banner),
    description: '',
    desktopAssetId: 'asset-1',
    mobileAssetId: null,
    mobileImage: null,
    cta: null,
  };
}

interface VendorFixture {
  id: string;
  name: string;
  isFeatured: boolean;
  featuredSortOrder: number;
  operationalStatus: string;
}

function makeVendor(overrides: Partial<VendorFixture> = {}): VendorFixture {
  return {
    id: 'vendor-1',
    name: 'HTX Nông nghiệp Sạch',
    isFeatured: true,
    featuredSortOrder: 0,
    operationalStatus: 'READY_FOR_SALE',
    ...overrides,
  };
}

function vendorRow(vendor: VendorFixture): Record<string, unknown> {
  return {
    id: vendor.id,
    name: vendor.name,
    displayName: null,
    slug: vendor.id,
    entityType: null,
    taxId: null,
    hotline: null,
    legalRepresentativeName: null,
    addressProvince: null,
    addressDistrict: null,
    addressWard: null,
    addressDetail: null,
    description: null,
    operationalStatus: vendor.operationalStatus,
    isFeatured: vendor.isFeatured,
    featuredSortOrder: vendor.featuredSortOrder,
    isActive: true,
    logo: null,
    cover: null,
    location: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function page(rows: readonly Record<string, unknown>[]): Record<string, unknown> {
  return {
    data: rows,
    meta: { page: 1, limit: 100, total: rows.length, totalPages: rows.length === 0 ? 0 : 1 },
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
  banners?: readonly BannerFixture[];
  vendors?: readonly VendorFixture[];
  bannersFail?: boolean;
  bannersHang?: boolean;
  publishFails?: string;
}

interface Call {
  method: string;
  path: string;
  search: URLSearchParams;
  body: unknown;
}

function mockApi(options: MockOptions = {}) {
  const banners = [...(options.banners ?? [makeBanner()])];
  const vendors = [...(options.vendors ?? [makeVendor()])];
  const calls: Call[] = [];

  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const url = new URL(input, 'http://localhost');
    const path = url.pathname;
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, path, search: url.searchParams, body });

    if (path.endsWith('/admin/banners') && method === 'GET') {
      if (options.bannersHang === true) return new Promise<Response>(() => undefined);
      if (options.bannersFail === true) return problemJson(500, 'Nổ');
      return json(page(banners.map(bannerRow)));
    }
    if (path.endsWith('/admin/banners') && method === 'POST') {
      return json({ data: bannerDetail(makeBanner({ id: 'banner-new', status: 'DRAFT' })) }, 201);
    }
    const publication = /\/admin\/banners\/([^/]+)\/publication$/.exec(path);
    if (publication !== null) {
      if (options.publishFails !== undefined) return problemJson(422, options.publishFails);
      const banner = banners.find((candidate) => candidate.id === publication[1]) ?? makeBanner();
      return json({ data: bannerDetail(banner) });
    }
    if (/\/admin\/banners\/[^/]+$/.test(path) && method === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    if (path.endsWith('/admin/media/uploads')) {
      return json(
        { data: { asset: { id: 'asset-new' }, uploadUrl: 'https://bucket.test/put' } },
        201,
      );
    }
    if (/\/admin\/media\/[^/]+\/confirmation$/.test(path)) {
      return json({ data: { id: 'asset-new' } });
    }
    if (path.endsWith('/admin/vendors') && method === 'GET') {
      const isFeatured = url.searchParams.get('isFeatured') === 'true';
      const search = url.searchParams.get('search') ?? '';
      return json(
        page(
          vendors
            .filter((vendor) => vendor.isFeatured === isFeatured)
            .filter((vendor) => vendor.name.toLowerCase().includes(search.toLowerCase()))
            .map(vendorRow),
        ),
      );
    }
    const featured = /\/admin\/vendors\/([^/]+)\/featured$/.exec(path);
    if (featured !== null && method === 'PATCH') {
      const vendor = vendors.find((candidate) => candidate.id === featured[1]) ?? makeVendor();
      return json({ data: vendorRow(vendor) });
    }

    if (path.endsWith('/admin/home-sections') && method === 'GET') {
      return json({ data: [] });
    }

    throw new Error(`Unmocked ${method} ${path}`);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { calls };
}

/** The bucket PUT goes through XHR, not `fetch`; answer it with a 200. */
class FakeXhr {
  status = 0;
  readonly requests: string[] = [];
  private readonly listeners = new Map<string, () => void>();
  open(method: string, url: string): void {
    this.requests.push(`${method} ${url}`);
  }
  setRequestHeader(name: string): void {
    this.requests.push(name);
  }
  addEventListener(type: string, listener: () => void): void {
    this.listeners.set(type, listener);
  }
  send(): void {
    this.status = 200;
    queueMicrotask(() => this.listeners.get('load')?.());
  }
}

function LocationProbe(): ReactElement {
  const location = useLocation();
  return <output data-testid="search">{location.search}</output>;
}

function renderPage(route = '/admin/storefront') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>
            <AdminStorefrontPage />
            <LocationProbe />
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

describe('AdminStorefrontPage — tabs', () => {
  it('opens on the banner tab and writes another tab into the URL', async () => {
    mockApi();
    renderPage();

    expect(screen.getByRole('tab', { name: 'Banner Trang chủ' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByText('Đặc sản OCOP 5 sao Quốc gia')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Thương hiệu / HTX' }));
    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent('tab=brands');
    });
  });

  it('opens the sections tab from the URL (Q39; behaviour in admin-storefront-sections.test.tsx)', async () => {
    mockApi();
    renderPage('/admin/storefront?tab=sections');

    expect(screen.getByRole('tab', { name: 'Phân khu Nổi bật' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByText('Chưa có phân khu nào')).toBeInTheDocument();
  });
});

describe('AdminStorefrontPage — banner states', () => {
  it('shows a busy placeholder while the list loads', () => {
    mockApi({ bannersHang: true });
    renderPage();

    expect(screen.getByLabelText('Đang tải')).toHaveAttribute('aria-busy', 'true');
  });

  it('says there is no banner yet when the list is empty', async () => {
    mockApi({ banners: [] });
    renderPage();

    expect(await screen.findByText('Chưa có banner nào')).toBeInTheDocument();
  });

  it('offers a retry when the list fails', async () => {
    mockApi({ bannersFail: true });
    renderPage();

    expect(await screen.findByText(/Không tải được danh sách banner/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });

  it('disables edit on a shown banner and explains why', async () => {
    mockApi();
    renderPage();

    await screen.findByText('Đặc sản OCOP 5 sao Quốc gia');
    expect(screen.getByRole('button', { name: 'Sửa' })).toBeDisabled();
    expect(screen.getByText(/Ẩn banner trước khi sửa/)).toBeInTheDocument();
  });
});

describe('AdminStorefrontPage — banner actions', () => {
  it('hides a shown banner through DELETE …/publication', async () => {
    const { calls } = mockApi();
    renderPage();
    await screen.findByText('Đặc sản OCOP 5 sao Quốc gia');

    fireEvent.click(screen.getByRole('button', { name: 'Ẩn' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ẩn banner' }));

    await waitFor(() => {
      expect(find(calls, 'DELETE', /\/admin\/banners\/banner-1\/publication$/)).toBeDefined();
    });
  });

  it('shows a hidden banner through POST …/publication and prints a refusal verbatim', async () => {
    const { calls } = mockApi({
      banners: [makeBanner({ status: 'DRAFT' })],
      publishFails: 'Đích đến CTA của banner chưa sẵn sàng hoặc không còn công khai',
    });
    renderPage();
    await screen.findByText('Đặc sản OCOP 5 sao Quốc gia');

    fireEvent.click(screen.getByRole('button', { name: 'Hiển thị' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hiển thị banner' }));

    expect(
      await screen.findByText('Đích đến CTA của banner chưa sẵn sàng hoặc không còn công khai'),
    ).toBeInTheDocument();
    expect(find(calls, 'POST', /\/admin\/banners\/banner-1\/publication$/)).toBeDefined();
  });

  it('deletes a banner through DELETE admin/banners/:id', async () => {
    const { calls } = mockApi();
    renderPage();
    await screen.findByText('Đặc sản OCOP 5 sao Quốc gia');

    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xóa banner' }));

    await waitFor(() => {
      expect(find(calls, 'DELETE', /\/admin\/banners\/banner-1$/)).toBeDefined();
    });
  });

  it('refuses to create without a name and an image, and sends nothing', async () => {
    const { calls } = mockApi();
    renderPage();
    await screen.findByText('Đặc sản OCOP 5 sao Quốc gia');

    fireEvent.click(screen.getByRole('button', { name: /Thêm Banner mới/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    expect(await within(dialog).findByText('Nhập tên banner.')).toBeInTheDocument();
    expect(find(calls, 'POST', /\/admin\/banners$/)).toBeUndefined();
  });

  it('uploads the picture, then creates a HOME_HERO banner with that asset', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const { calls } = mockApi();
    renderPage();
    await screen.findByText('Đặc sản OCOP 5 sao Quốc gia');

    fireEvent.click(screen.getByRole('button', { name: /Thêm Banner mới/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Tên banner/), {
      target: { value: 'Tết sum vầy' },
    });
    const file = new File(['png'], 'tet.png', { type: 'image/png' });
    fireEvent.change(within(dialog).getByLabelText('Hình ảnh'), { target: { files: [file] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(find(calls, 'POST', /\/admin\/banners$/)).toBeDefined();
    });
    expect(find(calls, 'POST', /\/admin\/media\/uploads$/)?.body).toMatchObject({
      mimeType: 'image/png',
      visibility: 'PUBLIC',
    });
    expect(find(calls, 'POST', /\/admin\/media\/asset-new\/confirmation$/)).toBeDefined();
    expect(find(calls, 'POST', /\/admin\/banners$/)?.body).toMatchObject({
      title: 'Tết sum vầy',
      desktopAssetId: 'asset-new',
      placement: 'HOME_HERO',
      sortOrder: 0,
      cta: null,
    });
  });
});

describe('AdminStorefrontPage — brands', () => {
  it('lists featured cooperatives and says when one is not on the home page', async () => {
    mockApi({
      vendors: [
        makeVendor(),
        makeVendor({ id: 'vendor-2', name: 'HTX Trà Thái Nguyên', operationalStatus: 'OFFLINE' }),
      ],
    });
    renderPage('/admin/storefront?tab=brands');

    expect(await screen.findByText('HTX Nông nghiệp Sạch')).toBeInTheDocument();
    expect(screen.getByText('HTX Trà Thái Nguyên')).toBeInTheDocument();
    expect(screen.getByText('Chưa hiển thị trên trang chủ')).toBeInTheDocument();
  });

  it('says there is no featured cooperative yet', async () => {
    mockApi({ vendors: [] });
    renderPage('/admin/storefront?tab=brands');

    expect(await screen.findByText('Chưa có HTX nổi bật')).toBeInTheDocument();
  });

  it('removes a cooperative with PATCH …/featured { isFeatured: false }', async () => {
    const { calls } = mockApi();
    renderPage('/admin/storefront?tab=brands');
    await screen.findByText('HTX Nông nghiệp Sạch');

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gỡ khỏi nổi bật' }));

    await waitFor(() => {
      expect(find(calls, 'PATCH', /\/admin\/vendors\/vendor-1\/featured$/)?.body).toEqual({
        isFeatured: false,
        featuredSortOrder: 0,
      });
    });
  });

  it('finds a cooperative by name and features it after the last one', async () => {
    const { calls } = mockApi({
      vendors: [
        makeVendor({ featuredSortOrder: 3 }),
        makeVendor({ id: 'vendor-9', name: 'HTX Cà phê Cầu Đất', isFeatured: false }),
      ],
    });
    renderPage('/admin/storefront?tab=brands');
    await screen.findByText('HTX Nông nghiệp Sạch');

    fireEvent.click(screen.getByRole('button', { name: /Thêm Thương hiệu \/ HTX/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Tìm HTX'), { target: { value: 'Cầu Đất' } });

    fireEvent.click(await within(dialog).findByRole('button', { name: 'Chọn HTX Cà phê Cầu Đất' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(find(calls, 'PATCH', /\/admin\/vendors\/vendor-9\/featured$/)?.body).toEqual({
        isFeatured: true,
        featuredSortOrder: 4,
      });
    });
    const search = calls.find(
      (call) => call.path.endsWith('/admin/vendors') && call.search.get('search') !== null,
    );
    expect(search?.search.get('isFeatured')).toBe('false');
  });
});
