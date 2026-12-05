import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminVendorDetailPage, AdminVendorsPage } from '@/features/admin-vendors';
import { toAdminVendor } from '@/features/admin-vendors/normalize';
import {
  buildProfilePatch,
  missingReadiness,
  profileRules,
  validateProfile,
  type ProfileValues,
} from '@/features/admin-vendors/profile-rules';
import type { RawAdminVendor } from '@/features/admin-vendors/types';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * `/admin/vendors` (plan/03, DR-0013). What is checked: the six table states
 * (empty and no-results stay apart), filters land on the URL and are translated
 * for the API, OFFLINE needs two beats, the featured action always sends both
 * keys, and the profile form sends only what changed.
 */

const LIVE_ID = '11111111-1111-4111-8111-111111111111';
const ONBOARDING_ID = '22222222-2222-4222-8222-222222222222';
const OFFLINE_ID = '33333333-3333-4333-8333-333333333333';

type Wire = RawAdminVendor;

function makeVendor(overrides: Partial<Wire> = {}): Wire {
  return {
    id: LIVE_ID,
    name: 'Hợp tác xã Chè Tân Cương',
    displayName: 'Chè Tân Cương',
    slug: 'che-tan-cuong',
    entityType: 'COOPERATIVE',
    taxId: '0101234567',
    hotline: '0901234567',
    legalRepresentativeName: 'Nguyễn Văn An',
    addressProvince: 'Thái Nguyên',
    addressDistrict: null,
    addressWard: 'Phường Tân Cương',
    addressDetail: 'Số 1',
    description: 'Chè xanh Tân Cương',
    operationalStatus: 'READY_FOR_SALE',
    isFeatured: true,
    featuredSortOrder: 7,
    isActive: true,
    logo: { url: 'https://cdn.test/logo.png', altText: 'Logo Chè', width: 64, height: 64 },
    cover: { url: 'https://cdn.test/cover.png', altText: 'Bìa Chè', width: 800, height: 300 },
    location: {
      provinceCode: 'TN',
      provinceName: 'Thái Nguyên',
      regionCode: 'NORTH',
      regionName: 'Miền Bắc',
    },
    createdAt: '2026-09-01T03:00:00.000Z',
    updatedAt: '2026-10-01T03:00:00.000Z',
    ...overrides,
  };
}

const LIVE = makeVendor();
const ONBOARDING = makeVendor({
  id: ONBOARDING_ID,
  name: 'Hợp tác xã Mật ong Mộc Châu',
  displayName: 'Mật ong Mộc Châu',
  slug: 'mat-ong-moc-chau',
  operationalStatus: 'ONBOARDING',
  isFeatured: false,
  featuredSortOrder: 0,
  description: null,
  logo: null,
  cover: null,
  location: null,
});
const OFFLINE = makeVendor({
  id: OFFLINE_ID,
  name: 'Hộ kinh doanh Nấm Lim',
  displayName: null,
  slug: 'nam-lim',
  operationalStatus: 'OFFLINE',
  isActive: false,
  isFeatured: false,
  featuredSortOrder: 0,
});

const PROVINCES = [
  {
    id: '44444444-4444-4444-8444-444444444444',
    code: 'TN',
    name: 'Thái Nguyên',
    regionCode: 'NORTH',
  },
  { id: '55555555-5555-4555-8555-555555555555', code: 'HN', name: 'Hà Nội', regionCode: 'NORTH' },
];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function problem(status: number, code: string): Response {
  return new Response(JSON.stringify({ status, title: 'Error', detail: 'x', code, traceId: 't' }), {
    status,
    headers: { 'Content-Type': 'application/problem+json' },
  });
}

interface MockOptions {
  vendors?: readonly Wire[];
  listFails?: boolean;
  listHangs?: boolean;
  patchResponse?: () => Response;
}

function mockApi(options: MockOptions = {}) {
  const vendors = options.vendors ?? [LIVE, ONBOARDING, OFFLINE];

  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const parsed = new URL(url, 'http://localhost');
    const path = parsed.pathname;
    const query = parsed.searchParams;

    if (path.endsWith('/provinces')) return json({ data: PROVINCES });

    if (method === 'PATCH') {
      if (options.patchResponse !== undefined) return options.patchResponse();
      const id = path.split('/').at(-2);
      return json({ data: vendors.find((vendor) => vendor.id === id) ?? LIVE });
    }

    if (path.endsWith('/orders/stats')) {
      return json({ data: { total: 0, overdueConfirmationCount: 0, byStatus: {} } });
    }
    if (path.endsWith('/orders')) {
      return json({ data: [], meta: { page: 1, limit: 5, total: 0, totalPages: 0 } });
    }
    if (path.endsWith('/finance/summary')) {
      return json({ data: { periodRevenueMinor: 0, availableBalanceMinor: 0 } });
    }
    if (path.endsWith('/finance/revenue-series')) return json({ data: { points: [] } });
    if (path.endsWith('/insights/overview')) {
      return json({
        data: {
          currencyCode: 'VND',
          period: { from: '2026-11-01T00:00:00.000Z', to: '2026-12-01T00:00:00.000Z' },
          previousPeriod: { from: '2026-10-01T00:00:00.000Z', to: '2026-11-01T00:00:00.000Z' },
          canViewRevenue: true,
          revenueComparison: null,
          categoryBreakdown: [],
          ocopStarBreakdown: [],
          promoChannelBreakdown: [],
          topProducts: [],
          fulfillmentFunnel: {
            placedCount: 0,
            confirmedCount: 0,
            shippedCount: 0,
            completedCount: 0,
            uniqueBuyerCount: 0,
            repeatBuyerCount: 0,
          },
          reviewsSummary: {
            totalReviews: 0,
            averageRatingBps: 0,
            repliedCount: 0,
            replyRateBps: 0,
            distribution: [],
            topHelpful: [],
            needsReply: [],
          },
        },
      });
    }

    const detail = /\/admin\/vendors\/([^/]+)$/.exec(path);
    if (detail !== null) {
      const found = vendors.find((vendor) => vendor.id === detail[1]);
      return found === undefined ? problem(404, 'VENDOR_NOT_FOUND') : json({ data: found });
    }

    if (path.endsWith('/admin/vendors')) {
      if (options.listHangs === true) return new Promise<Response>(() => undefined);
      if (options.listFails === true) return problem(500, 'INTERNAL');
      const status = query.get('operationalStatus');
      const active = query.get('isActive');
      const featured = query.get('isFeatured');
      const search = query.get('search');
      const limit = Number(query.get('limit') ?? '20');
      const rows = vendors.filter(
        (vendor) =>
          (status === null || vendor.operationalStatus === status) &&
          (active === null || String(vendor.isActive) === active) &&
          (featured === null || String(vendor.isFeatured) === featured) &&
          (search === null ||
            (typeof vendor.displayName === 'string' ? vendor.displayName : vendor.name)
              .toLowerCase()
              .includes(search.toLowerCase())),
      );
      return json({
        data: rows.slice(0, limit),
        meta: { page: 1, limit, total: rows.length, totalPages: rows.length === 0 ? 0 : 1 },
      });
    }

    throw new Error(`Unmocked ${method} ${url}`);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock };
}

type FetchMock = ReturnType<typeof mockApi>['fetchMock'];

function calls(fetchMock: FetchMock, method: string, fragment: string) {
  return fetchMock.mock.calls.filter(
    ([url, init]) => (init?.method ?? 'GET').toUpperCase() === method && url.includes(fragment),
  );
}

/** URLs of the table's own list requests (the three count tiles use `limit=1`). */
function tableListUrls(fetchMock: FetchMock): URL[] {
  return calls(fetchMock, 'GET', '/admin/vendors?')
    .map(([url]) => new URL(url, 'http://localhost'))
    .filter((url) => url.searchParams.get('limit') !== '1');
}

function bodyOf(call: [string, (RequestInit | undefined)?] | undefined): unknown {
  const body = call?.[1]?.body;
  return typeof body === 'string' ? JSON.parse(body) : undefined;
}

function LocationProbe(): ReactElement {
  const location = useLocation();
  return <output data-testid="search">{location.search}</output>;
}

function renderPage(route = '/admin/vendors') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>
            <AdminVendorsPage />
            <LocationProbe />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function renderDetail(vendorId: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/admin/vendors/${vendorId}`]}>
        <AbilityProvider>
          <ToastProvider>
            <Routes>
              <Route path="/admin/vendors" element={<LocationProbe />} />
              <Route path="/admin/vendors/:vendorId" element={<AdminVendorDetailPage />} />
            </Routes>
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function rowOf(name: string): HTMLElement {
  const row = screen.getByRole('link', { name }).closest('tr');
  if (row === null) throw new Error(`No row for ${name}`);
  return row;
}

beforeEach(() => {
  resetHttpClientForTests();
  window.localStorage.clear();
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
});

describe('AdminVendorsPage — table states', () => {
  it('marks the table busy while the list is in flight', () => {
    mockApi({ listHangs: true });
    renderPage();

    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
  });

  it('lists the vendors with the status chip, falling back to the registered name', async () => {
    mockApi();
    renderPage();

    expect(await screen.findByRole('link', { name: 'Chè Tân Cương' })).toBeInTheDocument();
    // `displayName` is null for the third vendor, so the registered name is used.
    expect(screen.getByRole('link', { name: 'Hộ kinh doanh Nấm Lim' })).toBeInTheDocument();
    expect(within(rowOf('Chè Tân Cương')).getByText('Đang bán')).toBeInTheDocument();
    expect(within(rowOf('Mật ong Mộc Châu')).getByText('Đang hoàn thiện')).toBeInTheDocument();
  });

  it('says there are no vendors yet, and points at the applications queue, not a create button', async () => {
    mockApi({ vendors: [] });
    renderPage();

    expect(await screen.findByText('Chưa có gian hàng nào')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đến hồ sơ chờ thẩm định' })).toHaveAttribute(
      'href',
      '/admin/vendor-applications',
    );
    expect(screen.queryByText('Không có gian hàng khớp bộ lọc')).not.toBeInTheDocument();
  });

  it('keeps no-results apart from empty, and its button clears the four filters', async () => {
    mockApi({ vendors: [LIVE] });
    renderPage('/admin/vendors?status=OFFLINE&active=false&q=zzz&page=3');

    expect(await screen.findByText('Không có gian hàng khớp bộ lọc')).toBeInTheDocument();
    expect(screen.queryByText('Chưa có gian hàng nào')).not.toBeInTheDocument();

    const empty = screen.getByText('Không có gian hàng khớp bộ lọc').closest('td');
    if (empty === null) throw new Error('No-results cell not found');
    fireEvent.click(within(empty).getByRole('button', { name: 'Xoá bộ lọc' }));

    expect(await screen.findByRole('link', { name: 'Chè Tân Cương' })).toBeInTheDocument();
    expect(screen.getByTestId('search')).toHaveTextContent('');
  });

  it('shows an error state with a retry', async () => {
    const { fetchMock } = mockApi({ listFails: true });
    renderPage();

    expect(await screen.findByText('Không tải được danh sách gian hàng')).toBeInTheDocument();
    const before = tableListUrls(fetchMock).length;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(tableListUrls(fetchMock).length).toBeGreaterThan(before);
    });
  });

  it('offers no sort control, no create and no delete', async () => {
    mockApi();
    renderPage();
    await screen.findByRole('link', { name: 'Chè Tân Cương' });

    expect(
      within(screen.getByRole('table')).queryAllByRole('button', { name: /sắp xếp/i }),
    ).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /thêm gian hàng|xoá gian hàng/i })).toBeNull();
  });
});

describe('AdminVendorsPage — counts', () => {
  it('reads each tile from meta.total of a limit=1 query', async () => {
    const { fetchMock } = mockApi();
    renderPage();

    const tiles = await screen.findByRole('region', { name: 'Số gian hàng theo trạng thái' });
    await waitFor(() => {
      expect(within(tiles).getAllByText('1')).toHaveLength(3);
    });
    const statuses = calls(fetchMock, 'GET', 'limit=1').map(([url]) =>
      new URL(url, 'http://localhost').searchParams.get('operationalStatus'),
    );
    expect(statuses.sort()).toEqual(['OFFLINE', 'ONBOARDING', 'READY_FOR_SALE']);
  });

  it('turns a tile into a status filter', async () => {
    mockApi();
    renderPage();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Lọc danh sách theo trạng thái: Đang tắt' }),
    );

    expect(screen.getByTestId('search')).toHaveTextContent('status=OFFLINE');
  });
});

describe('AdminVendorsPage — filters, URL and API query', () => {
  it('writes the filters to the URL and sends the API its own parameter names', async () => {
    const { fetchMock } = mockApi();
    renderPage('/admin/vendors?page=2');
    await screen.findByRole('link', { name: 'Chè Tân Cương' });

    fireEvent.change(screen.getByRole('combobox', { name: 'Lọc theo trạng thái' }), {
      target: { value: 'OFFLINE' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Lọc theo hoạt động' }), {
      target: { value: 'false' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Lọc theo tiêu biểu' }), {
      target: { value: 'false' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Tìm gian hàng' }), {
      target: { value: 'Nấm' },
    });

    const search = new URLSearchParams(screen.getByTestId('search').textContent);
    expect(search.get('status')).toBe('OFFLINE');
    expect(search.get('active')).toBe('false');
    expect(search.get('featured')).toBe('false');
    expect(search.get('q')).toBe('Nấm');
    // Any filter change goes back to page 1.
    expect(search.has('page')).toBe(false);

    await screen.findByRole('link', { name: 'Hộ kinh doanh Nấm Lim' });
    const latest = tableListUrls(fetchMock).at(-1)?.searchParams;
    // Translated, not forwarded: the schema is `.strict()` and a stray key is a 400.
    expect(latest?.get('operationalStatus')).toBe('OFFLINE');
    expect(latest?.get('isActive')).toBe('false');
    expect(latest?.get('isFeatured')).toBe('false');
    expect(latest?.get('search')).toBe('Nấm');
    for (const stray of ['status', 'active', 'featured', 'q', 'vendor']) {
      expect(latest?.has(stray)).toBe(false);
    }
  });

  it('draws a chip per active filter and removes just that one', async () => {
    mockApi();
    renderPage('/admin/vendors?status=OFFLINE&active=false');
    await screen.findByRole('link', { name: 'Hộ kinh doanh Nấm Lim' });

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ lọc Trạng thái: Đang tắt' }));

    expect(screen.getByTestId('search')).toHaveTextContent('?active=false');
    expect(screen.getByTestId('search')).not.toHaveTextContent('status');
  });

  it('treats an unknown status in the URL as not filtered instead of sending a 400', async () => {
    const { fetchMock } = mockApi();
    renderPage('/admin/vendors?status=BANANA&active=maybe');
    await screen.findByRole('link', { name: 'Chè Tân Cương' });

    const first = tableListUrls(fetchMock)[0]?.searchParams;
    expect(first?.has('operationalStatus')).toBe(false);
    expect(first?.has('isActive')).toBe(false);
  });
});

describe('OperationModal', () => {
  async function openOperation(name: string) {
    fireEvent.click(within(rowOf(name)).getByRole('button', { name: 'Đổi trạng thái' }));
    return screen.findByRole('dialog', { name: 'Đổi trạng thái gian hàng' });
  }

  it('needs two beats for OFFLINE and sends nothing before the second', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByRole('link', { name: 'Chè Tân Cương' });

    const dialog = await openOperation('Chè Tân Cương');
    fireEvent.change(within(dialog).getByLabelText('Trạng thái vận hành'), {
      target: { value: 'OFFLINE' },
    });

    // Beat one: the button only moves on, and no consequence is shown yet.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Chuyển sang Đang tắt' }));
    expect(calls(fetchMock, 'PATCH', '/operation')).toHaveLength(0);

    // Beat two: the consequences are announced, the button changes, still nothing sent.
    expect(within(dialog).getByRole('alert')).toHaveTextContent('biến mất khỏi sàn mua sắm');
    expect(within(dialog).getByText(/không cần xuất bản lại/)).toBeInTheDocument();
    expect(calls(fetchMock, 'PATCH', '/operation')).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận tắt gian hàng' }));

    await waitFor(() => {
      expect(calls(fetchMock, 'PATCH', `/admin/vendors/${LIVE_ID}/operation`)).toHaveLength(1);
    });
    // `isActive` did not change, so only the status travels.
    expect(bodyOf(calls(fetchMock, 'PATCH', '/operation')[0])).toEqual({
      operationalStatus: 'OFFLINE',
    });
  });

  it('does not close on the scrim and goes back to beat one when the choice changes', async () => {
    mockApi();
    renderPage();
    await screen.findByRole('link', { name: 'Chè Tân Cương' });

    const dialog = await openOperation('Chè Tân Cương');
    fireEvent.change(within(dialog).getByLabelText('Trạng thái vận hành'), {
      target: { value: 'OFFLINE' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Chuyển sang Đang tắt' }));
    expect(
      within(dialog).getByRole('button', { name: 'Xác nhận tắt gian hàng' }),
    ).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText('Trạng thái vận hành'), {
      target: { value: 'ONBOARDING' },
    });
    expect(within(dialog).queryByRole('button', { name: 'Xác nhận tắt gian hàng' })).toBeNull();
    expect(within(dialog).getByText(/Chuyển về "Đang hoàn thiện"/)).toBeInTheDocument();
  });

  it('needs two beats to clear isActive, and one to set it back', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByRole('link', { name: 'Chè Tân Cương' });

    const dialog = await openOperation('Chè Tân Cương');
    fireEvent.click(within(dialog).getByLabelText('Gian hàng đang hoạt động'));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }));
    expect(calls(fetchMock, 'PATCH', '/operation')).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận ngừng hoạt động' }));
    await waitFor(() => {
      expect(calls(fetchMock, 'PATCH', `/admin/vendors/${LIVE_ID}/operation`)).toHaveLength(1);
    });
    expect(bodyOf(calls(fetchMock, 'PATCH', '/operation')[0])).toEqual({
      operationalStatus: 'READY_FOR_SALE',
      isActive: false,
    });
  });

  it('sets isActive back on in one beat', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByRole('link', { name: OFFLINE.name });

    const dialog = await openOperation(OFFLINE.name);
    fireEvent.click(within(dialog).getByLabelText('Gian hàng đang hoạt động'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(calls(fetchMock, 'PATCH', `/admin/vendors/${OFFLINE_ID}/operation`)).toHaveLength(1);
    });
  });

  it('lists what is missing for READY_FOR_SALE, keeps the button enabled, and sends isActive only when changed', async () => {
    const { fetchMock } = mockApi({ patchResponse: () => problem(409, 'RESOURCE_CONFLICT') });
    renderPage();
    await screen.findByRole('link', { name: 'Mật ong Mộc Châu' });

    const dialog = await openOperation('Mật ong Mộc Châu');
    fireEvent.change(within(dialog).getByLabelText('Trạng thái vận hành'), {
      target: { value: 'READY_FOR_SALE' },
    });
    fireEvent.change(within(dialog).getByLabelText('Trạng thái vận hành'), {
      target: { value: 'ONBOARDING' },
    });
    fireEvent.change(within(dialog).getByLabelText('Trạng thái vận hành'), {
      target: { value: 'READY_FOR_SALE' },
    });

    expect(within(dialog).getByText('Chưa có mô tả')).toBeInTheDocument();
    // "Chưa có logo hiển thị được", never "Chưa có logo": null covers an unresolved URL too.
    expect(within(dialog).getByText('Chưa có logo hiển thị được')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Không xác định được địa phương theo danh mục'),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText('Gian hàng chưa được đánh dấu đang hoạt động')).toBeNull();

    // The server knows two conditions the client cannot, so the button is never disabled on the list.
    const submit = within(dialog).getByRole('button', { name: 'Lưu thay đổi' });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);

    // The 409 is explained from its code, not from the backend's sentence.
    expect(
      await within(dialog).findByText(/Gian hàng chưa đủ điều kiện mở bán/),
    ).toBeInTheDocument();
    expect(bodyOf(calls(fetchMock, 'PATCH', '/operation')[0])).toEqual({
      operationalStatus: 'READY_FOR_SALE',
    });
  });

  it('explains a suspension and links to Platform operations instead of rebuilding it', async () => {
    mockApi({ patchResponse: () => problem(409, 'VENDOR_SUSPENDED') });
    renderPage();
    await screen.findByRole('link', { name: 'Hộ kinh doanh Nấm Lim' });

    const dialog = await openOperation('Hộ kinh doanh Nấm Lim');
    fireEvent.click(within(dialog).getByLabelText('Gian hàng đang hoạt động'));
    fireEvent.change(within(dialog).getByLabelText('Trạng thái vận hành'), {
      target: { value: 'READY_FOR_SALE' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    expect(await within(dialog).findByText(/đang bị tạm khoá/)).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Gỡ khoá tại Vận hành sàn' })).toHaveAttribute(
      'href',
      '/admin/operations',
    );
  });

  it('warns that clearing "active" hides the whole page, as a separate switch from the status', async () => {
    mockApi();
    renderPage();
    await screen.findByRole('link', { name: 'Chè Tân Cương' });

    const dialog = await openOperation('Chè Tân Cương');
    expect(within(dialog).getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled();
    fireEvent.click(within(dialog).getByLabelText('Gian hàng đang hoạt động'));

    expect(within(dialog).getByRole('alert')).toHaveTextContent('cả trang gian hàng');
    // Clearing it is as heavy as OFFLINE, so the button only moves on (two beats).
    expect(within(dialog).getByRole('button', { name: 'Tiếp tục' })).toBeEnabled();
  });
});

describe('FeaturedModal', () => {
  it('always sends both keys, with the current order, when switching featuring off', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByRole('link', { name: 'Chè Tân Cương' });

    fireEvent.click(
      within(rowOf('Chè Tân Cương')).getByRole('button', { name: 'Gian hàng tiêu biểu' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Gian hàng tiêu biểu' });
    // Pre-filled from the current value, so switching off does not reset it to 0.
    expect(within(dialog).getByLabelText('Thứ tự nổi bật')).toHaveValue(7);
    // No "reason" box: the DTO has two keys and the audit row stores none.
    expect(within(dialog).queryByRole('textbox')).toBeNull();

    fireEvent.click(within(dialog).getByLabelText(/Hiển thị là gian hàng tiêu biểu/));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    await waitFor(() => {
      expect(calls(fetchMock, 'PATCH', `/admin/vendors/${LIVE_ID}/featured`)).toHaveLength(1);
    });
    expect(bodyOf(calls(fetchMock, 'PATCH', '/featured')[0])).toEqual({
      isFeatured: false,
      featuredSortOrder: 7,
    });
  });

  it('rejects a negative or fractional order before sending', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByRole('link', { name: 'Chè Tân Cương' });

    fireEvent.click(
      within(rowOf('Chè Tân Cương')).getByRole('button', { name: 'Gian hàng tiêu biểu' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Gian hàng tiêu biểu' });
    fireEvent.change(within(dialog).getByLabelText('Thứ tự nổi bật'), { target: { value: '-1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    expect(await within(dialog).findByText('Nhập một số nguyên từ 0 trở lên')).toBeInTheDocument();
    expect(calls(fetchMock, 'PATCH', '/featured')).toHaveLength(0);
  });
});

describe('Detail page and profile form', () => {
  it('links each row to its own page', async () => {
    mockApi();
    renderPage();

    expect(await screen.findByRole('link', { name: 'Chè Tân Cương' })).toHaveAttribute(
      'href',
      `/admin/vendors/${LIVE_ID}`,
    );
  });

  it('reads the shop and its overview from the admin endpoints only', async () => {
    const { fetchMock } = mockApi();
    renderDetail(LIVE_ID);

    expect(await screen.findByRole('heading', { name: 'Chè Tân Cương' })).toBeInTheDocument();
    expect(screen.getByText('0101234567')).toBeInTheDocument();
    expect(screen.getByText('Hợp tác xã')).toBeInTheDocument();
    expect(screen.getByAltText('Logo Chè')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tạm khoá tại Vận hành sàn' })).toHaveAttribute(
      'href',
      '/admin/operations',
    );
    expect(screen.getByRole('link', { name: /Danh sách gian hàng/ })).toHaveAttribute(
      'href',
      '/admin/vendors',
    );

    await waitFor(() => {
      expect(calls(fetchMock, 'GET', `/admin/vendors/${LIVE_ID}/orders/stats`)).toHaveLength(1);
    });
    expect(calls(fetchMock, 'GET', `/admin/vendors/${LIVE_ID}/orders?`).length).toBeGreaterThan(0);
    expect(calls(fetchMock, 'GET', '/api/v1/vendor/')).toHaveLength(0);
  });

  it('says so, and offers a way out, for a vendor that does not exist', async () => {
    mockApi();
    renderDetail('99999999-9999-4999-8999-999999999999');

    expect(await screen.findByText('Không tìm thấy gian hàng')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Danh sách gian hàng/ }));
    expect(await screen.findByTestId('search')).toBeInTheDocument();
  });

  it('warns when the catalogue province differs from the one in the application', async () => {
    mockApi({ vendors: [makeVendor({ addressProvince: 'Hà Nội' })] });
    renderDetail(LIVE_ID);

    expect(await screen.findByText(/Tỉnh theo danh mục hành chính khác/)).toBeInTheDocument();
  });

  it('sends only the changed field, and nothing when nothing changed', async () => {
    const { fetchMock } = mockApi();
    renderDetail(LIVE_ID);

    const save = await screen.findByRole('button', { name: 'Lưu hồ sơ' });
    expect(save).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Hotline'), { target: { value: '0909 000 111' } });
    expect(save).toBeEnabled();
    fireEvent.click(save);

    await waitFor(() => {
      expect(calls(fetchMock, 'PATCH', `/admin/vendors/${LIVE_ID}/profile`)).toHaveLength(1);
    });
    expect(bodyOf(calls(fetchMock, 'PATCH', '/profile')[0])).toEqual({ hotline: '0909 000 111' });
  });

  it('blocks blanking the description of a live vendor before the server does', async () => {
    const { fetchMock } = mockApi();
    renderDetail(LIVE_ID);

    fireEvent.change(await screen.findByLabelText(/^Mô tả/), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu hồ sơ' }));

    expect(await screen.findByText('Gian hàng đang bán cần có mô tả')).toBeInTheDocument();
    expect(calls(fetchMock, 'PATCH', '/profile')).toHaveLength(0);
  });
});

describe('profile rules', () => {
  const original: ProfileValues = {
    displayName: 'Chè Tân Cương',
    description: 'Chè xanh',
    hotline: '0901234567',
    provinceId: 'p-1',
  };

  it('diffs against the loaded values and turns a cleared optional field into null', () => {
    expect(buildProfilePatch(original, {})).toEqual({});
    expect(buildProfilePatch(original, { hotline: ' 0901234567 ' })).toEqual({});
    expect(buildProfilePatch(original, { hotline: '', provinceId: 'p-2' })).toEqual({
      hotline: null,
      provinceId: 'p-2',
    });
  });

  it('forbids a live vendor to drop its description or province, and nobody else', () => {
    expect(profileRules('READY_FOR_SALE')).toEqual({
      isDescriptionRequired: true,
      isProvinceClearable: false,
    });
    expect(profileRules('OFFLINE')).toEqual({
      isDescriptionRequired: false,
      isProvinceClearable: true,
    });
    expect(
      validateProfile(profileRules('READY_FOR_SALE'), original, {
        description: '',
        provinceId: '',
      }),
    ).toEqual({ description: 'required', provinceId: 'required' });
    expect(validateProfile(profileRules('ONBOARDING'), original, { description: '' })).toEqual({});
  });

  it('narrows the status by constant list and reads readiness off the response', () => {
    const vendor = toAdminVendor(
      makeVendor({ operationalStatus: 'BANANA', logo: null, location: null }),
    );
    expect(vendor.operationalStatus).toBeUndefined();
    expect(missingReadiness(vendor, false)).toEqual(['isActive', 'location', 'logo']);
  });
});
