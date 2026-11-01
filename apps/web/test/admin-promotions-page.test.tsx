import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuthStore } from '@/entities/session';
import { AdminPromotionsPage } from '@/features/admin-promotions';
import { currentVnMonth, previousMonth } from '@/features/admin-promotions/period';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * "Quản lý ưu đãi" (plan/09 §3.4, DR-0042 §4). What is checked here: the three
 * tiles read `stats?month` and honour a null budget, the table reaches its
 * loading / empty / error states, "Hết lượt" is derived on the client, locked
 * fields stay out of a PATCH, and each modal calls the endpoint it names.
 */

interface VoucherFixture {
  id: string;
  code: string;
  title: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  maxDiscountMinor: number | null;
  minOrderValueMinor: number;
  usageLimit: number | null;
  usedCount: number;
  state: 'RUNNING' | 'SCHEDULED' | 'PAUSED' | 'EXPIRED';
  isActive: boolean;
  lockedFields: string[];
}

/** Q36: a redeemed voucher keeps its name and description editable. */
const LOCKED_BY_USAGE = [
  'code',
  'discountType',
  'discountValue',
  'minOrderValueMinor',
  'maxDiscountMinor',
  'startsAt',
];

function makeVoucher(overrides: Partial<VoucherFixture> = {}): VoucherFixture {
  return {
    id: 'v-running',
    code: 'OCOP50K',
    title: 'Giảm 50.000đ',
    discountType: 'FIXED_AMOUNT',
    discountValue: 50_000,
    maxDiscountMinor: null,
    minOrderValueMinor: 300_000,
    usageLimit: 500,
    usedCount: 234,
    state: 'RUNNING',
    isActive: true,
    lockedFields: LOCKED_BY_USAGE,
    ...overrides,
  };
}

const RUNNING = makeVoucher();
const SCHEDULED = makeVoucher({
  id: 'v-scheduled',
  code: 'TETOCOP',
  title: 'Tết OCOP',
  discountValue: 100_000,
  usageLimit: 1000,
  usedCount: 0,
  state: 'SCHEDULED',
  lockedFields: [],
});
const EXHAUSTED = makeVoucher({
  id: 'v-exhausted',
  code: 'FREESHIP',
  usageLimit: 500,
  usedCount: 500,
  state: 'EXPIRED',
});
const PAUSED_USED = makeVoucher({
  id: 'v-paused',
  code: 'MUATHU20',
  discountType: 'PERCENTAGE',
  discountValue: 20,
  maxDiscountMinor: 100_000,
  state: 'PAUSED',
  isActive: false,
});

function toWire(voucher: VoucherFixture): Record<string, unknown> {
  return {
    ...voucher,
    description: null,
    voucherScope: 'ORDER_DISCOUNT',
    startsAt: '2026-09-01T00:00:00.000Z',
    expiresAt: '2027-09-30T00:00:00.000Z',
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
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
  vouchers?: readonly VoucherFixture[];
  listFails?: boolean;
  listHangs?: boolean;
  allocatedMinor?: number | null;
  spentMinor?: number;
}

function mockApi(options: MockOptions = {}) {
  const vouchers = options.vouchers ?? [RUNNING, SCHEDULED, EXHAUSTED, PAUSED_USED];

  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const parsed = new URL(url, 'http://localhost');
    const path = parsed.pathname;

    if (path.endsWith('/admin/platform-vouchers/stats')) {
      const month = parsed.searchParams.get('month') ?? '';
      const isPrevious = month !== currentVnMonth();
      return json({
        data: {
          month,
          runningCount: 12,
          monthlyUsageCount: isPrevious ? 2000 : 2400,
          budget: {
            allocatedMinor: options.allocatedMinor ?? null,
            spentMinor: options.spentMinor ?? 45_200_000,
          },
        },
      });
    }

    if (path.endsWith('/admin/platform-vouchers') && method === 'GET') {
      if (options.listHangs === true) return new Promise<Response>(() => undefined);
      if (options.listFails === true) return problemJson(500, 'Nổ');
      const state = parsed.searchParams.get('state');
      const rows = vouchers.filter((voucher) => state === null || voucher.state === state);
      return json({
        data: rows.map(toWire),
        meta: { page: 1, limit: 20, total: rows.length, totalPages: rows.length === 0 ? 0 : 1 },
      });
    }

    if (path.endsWith('/admin/platform-vouchers') && method === 'POST') {
      return json({ data: toWire(SCHEDULED) }, 201);
    }

    if (path.includes('/activation')) {
      return json({ data: toWire({ ...RUNNING, isActive: method === 'POST' }) });
    }

    if (path.includes('/admin/platform-voucher-budgets/') && method === 'PUT') {
      const month = path.split('/').pop() ?? '';
      const body = bodyOf([url, init]) as { amountMinor: number };
      return json({
        data: { month, amountMinor: body.amountMinor, updatedAt: '2026-11-01T00:00:00.000Z' },
      });
    }

    if (method === 'PATCH') return json({ data: toWire(RUNNING) });
    if (method === 'DELETE') return new Response(null, { status: 204 });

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

function bodyOf(call: [string, (RequestInit | undefined)?] | undefined): unknown {
  const body = call?.[1]?.body;
  return typeof body === 'string' ? JSON.parse(body) : undefined;
}

function LocationProbe(): ReactElement {
  const location = useLocation();
  return <output data-testid="search">{location.search}</output>;
}

function renderPage(route = '/admin/promotions') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <ToastProvider>
          <AdminPromotionsPage />
          <LocationProbe />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function rowOf(code: string): HTMLElement {
  const row = screen.getByText(code).closest('tr');
  if (row === null) throw new Error(`No row for ${code}`);
  return row;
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
});

describe('AdminPromotionsPage — tiles and states', () => {
  it('shows skeleton rows while the list is in flight', () => {
    mockApi({ listHangs: true });
    renderPage();

    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
  });

  it('prints the three tiles and says no budget is set when allocatedMinor is null', async () => {
    const { fetchMock } = mockApi();
    renderPage();

    expect(await screen.findByText('Voucher đang hoạt động')).toBeInTheDocument();
    expect(await screen.findByText('Chưa đặt ngân sách')).toBeInTheDocument();
    expect(screen.getByText('Tăng 20% so với tháng trước')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(calls(fetchMock, 'GET', `stats?month=${currentVnMonth()}`)).not.toHaveLength(0);
  });

  it('draws the budget bar only once a budget exists', async () => {
    mockApi({ allocatedMinor: 100_000_000 });
    renderPage();

    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText('45% ngân sách đã sử dụng')).toBeInTheDocument();
  });

  it.each([
    [80_000_000, 'bg-primary'],
    [80_000_001, 'bg-warning'],
    [100_000_000, 'bg-warning'],
    [100_000_001, 'bg-destructive'],
  ])('colours the budget bar for %d spent of 100M as %s', async (spentMinor, fill) => {
    mockApi({ allocatedMinor: 100_000_000, spentMinor });
    renderPage();

    const bar = await screen.findByRole('progressbar');
    expect(bar.firstElementChild).toHaveClass(fill);
  });

  it('raises an alert only once spending goes over the budget, and keeps vouchers running', async () => {
    const { fetchMock } = mockApi({ allocatedMinor: 40_000_000 });
    renderPage();

    expect(await screen.findByText(/Đã vượt ngân sách trợ giá tháng/)).toBeInTheDocument();
    expect(calls(fetchMock, 'DELETE', '/activation')).toHaveLength(0);
  });

  it('shows no overspend alert within the budget', async () => {
    mockApi({ allocatedMinor: 100_000_000 });
    renderPage();

    await screen.findByRole('progressbar');
    expect(screen.queryByText(/Đã vượt ngân sách trợ giá tháng/)).not.toBeInTheDocument();
  });

  it('sets the budget of the selected month with PUT', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('Chưa đặt ngân sách');

    fireEvent.click(screen.getByRole('button', { name: 'Đặt ngân sách' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Đặt ngân sách tháng' }));
    fireEvent.change(dialog.getByLabelText(/Ngân sách tháng/), {
      target: { value: '100000000' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu ngân sách' }));

    const path = `/admin/platform-voucher-budgets/${currentVnMonth()}`;
    await waitFor(() => {
      expect(calls(fetchMock, 'PUT', path)).toHaveLength(1);
    });
    expect(bodyOf(calls(fetchMock, 'PUT', path)[0])).toStrictEqual({ amountMinor: 100_000_000 });
  });

  it('prefills the edit dialog and refuses a negative or fractional amount', async () => {
    const { fetchMock } = mockApi({ allocatedMinor: 100_000_000 });
    renderPage();
    await screen.findByRole('progressbar');

    fireEvent.click(screen.getByRole('button', { name: 'Sửa ngân sách' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Sửa ngân sách tháng' }));
    const amount = dialog.getByLabelText(/Ngân sách tháng/);
    expect(amount).toHaveValue(100_000_000);

    fireEvent.change(amount, { target: { value: '1.5' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu ngân sách' }));

    expect(await dialog.findByText('Ngân sách phải là số nguyên không âm')).toBeInTheDocument();
    expect(calls(fetchMock, 'PUT', '/admin/platform-voucher-budgets/')).toHaveLength(0);
  });

  it('asks stats for the month the period select picks', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('OCOP50K');

    const earlier = previousMonth(currentVnMonth());
    fireEvent.change(screen.getByRole('combobox', { name: 'Kỳ thống kê' }), {
      target: { value: earlier },
    });

    await waitFor(() => {
      expect(screen.getByTestId('search')).toHaveTextContent(`month=${earlier}`);
    });
    expect(calls(fetchMock, 'GET', `stats?month=${earlier}`)).not.toHaveLength(0);
  });

  it('shows the empty state when the platform has no voucher', async () => {
    mockApi({ vouchers: [] });
    renderPage();

    expect(await screen.findByText('Chưa có voucher toàn sàn nào')).toBeInTheDocument();
  });

  it('shows the error state with a retry button when the list fails', async () => {
    mockApi({ listFails: true });
    renderPage();

    expect(await screen.findByText('Không tải được danh sách voucher')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Thử lại' }).length).toBeGreaterThan(0);
  });

  it('sends the state tab to the API as ?state', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('OCOP50K');

    fireEvent.click(screen.getByRole('tab', { name: 'Tạm dừng' }));

    await waitFor(() => {
      expect(
        calls(fetchMock, 'GET', 'platform-vouchers?page=1&limit=20&state=PAUSED'),
      ).toHaveLength(1);
    });
  });
});

describe('AdminPromotionsPage — rows and actions', () => {
  it('derives "Hết lượt" from usedCount and offers only "Gia hạn" for it', async () => {
    mockApi();
    renderPage();
    await screen.findByText('FREESHIP');

    const row = within(rowOf('FREESHIP'));
    expect(row.getByText('Hết lượt')).toBeInTheDocument();
    expect(row.getByRole('button', { name: 'Gia hạn' })).toBeInTheDocument();
    expect(row.queryByRole('button', { name: 'Sửa' })).not.toBeInTheDocument();
  });

  it('creates a voucher with the name and no cap for a fixed amount', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('OCOP50K');

    fireEvent.click(screen.getByRole('button', { name: 'Tạo Voucher toàn sàn' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Tạo Voucher mới' }));
    expect(dialog.queryByLabelText('Giảm tối đa')).not.toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText(/Mã voucher/), { target: { value: 'NEW50' } });
    fireEvent.change(dialog.getByLabelText(/Tên voucher/), { target: { value: 'Giảm 50K' } });
    fireEvent.change(dialog.getByLabelText(/Giá trị giảm/), { target: { value: '50000' } });
    fireEvent.change(dialog.getByLabelText('Tổng số lượng'), { target: { value: '100' } });
    fireEvent.change(dialog.getByLabelText('Bắt đầu'), { target: { value: '2026-12-01T00:00' } });
    fireEvent.change(dialog.getByLabelText('Kết thúc'), { target: { value: '2026-12-31T00:00' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Tạo voucher' }));

    await waitFor(() => {
      expect(calls(fetchMock, 'POST', '/admin/platform-vouchers')).toHaveLength(1);
    });
    expect(bodyOf(calls(fetchMock, 'POST', '/admin/platform-vouchers')[0])).toMatchObject({
      code: 'NEW50',
      title: 'Giảm 50K',
      discountType: 'FIXED_AMOUNT',
      discountValue: 50_000,
      maxDiscountMinor: null,
      usageLimit: 100,
    });
  });

  it('shows "Giảm tối đa" only for a percentage', async () => {
    mockApi();
    renderPage();
    await screen.findByText('OCOP50K');

    fireEvent.click(screen.getByRole('button', { name: 'Tạo Voucher toàn sàn' }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Loại giảm'), { target: { value: 'PERCENTAGE' } });

    expect(await dialog.findByLabelText('Giảm tối đa')).toBeInTheDocument();
  });

  it('keeps locked fields disabled and out of the PATCH of a redeemed voucher', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('OCOP50K');

    fireEvent.click(within(rowOf('OCOP50K')).getByRole('button', { name: 'Sửa' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Chỉnh sửa Voucher' }));
    expect(dialog.getByLabelText(/Mã voucher/)).toBeDisabled();
    expect(dialog.getByLabelText(/Giá trị giảm/)).toBeDisabled();

    fireEvent.change(dialog.getByLabelText('Tổng số lượng'), { target: { value: '800' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(calls(fetchMock, 'PATCH', '/admin/platform-vouchers/v-running')).toHaveLength(1);
    });
    expect(
      bodyOf(calls(fetchMock, 'PATCH', '/admin/platform-vouchers/v-running')[0]),
    ).toStrictEqual({ usageLimit: 800 });
  });

  it('lets a redeemed voucher change its name and description (Q36)', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('OCOP50K');

    fireEvent.click(within(rowOf('OCOP50K')).getByRole('button', { name: 'Sửa' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Chỉnh sửa Voucher' }));
    expect(dialog.getByLabelText(/Tên voucher/)).toBeEnabled();
    expect(dialog.getByLabelText('Mô tả')).toBeEnabled();

    fireEvent.change(dialog.getByLabelText(/Tên voucher/), { target: { value: 'Giảm 60K' } });
    fireEvent.change(dialog.getByLabelText('Mô tả'), { target: { value: '  Toàn sàn  ' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(calls(fetchMock, 'PATCH', '/admin/platform-vouchers/v-running')).toHaveLength(1);
    });
    expect(
      bodyOf(calls(fetchMock, 'PATCH', '/admin/platform-vouchers/v-running')[0]),
    ).toStrictEqual({ title: 'Giảm 60K', description: 'Toàn sàn' });
  });

  it('pauses through the confirmation dialog with DELETE /activation', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('OCOP50K');

    fireEvent.click(within(rowOf('OCOP50K')).getByRole('button', { name: 'Tạm dừng' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Tạm dừng Voucher' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Tạm dừng' }));

    await waitFor(() => {
      expect(calls(fetchMock, 'DELETE', '/v-running/activation')).toHaveLength(1);
    });
  });

  it('resumes a paused voucher with POST /activation', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('MUATHU20');

    fireEvent.click(within(rowOf('MUATHU20')).getByRole('button', { name: 'Tiếp tục' }));

    await waitFor(() => {
      expect(calls(fetchMock, 'POST', '/v-paused/activation')).toHaveLength(1);
    });
  });

  it('disables "Xoá" with a reason once a voucher has been redeemed', async () => {
    mockApi();
    renderPage();
    await screen.findByText('MUATHU20');

    const button = within(rowOf('MUATHU20')).getByRole('button', { name: 'Xoá' });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(/không xoá được/);
  });

  it('deletes an unredeemed voucher through the danger dialog', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('TETOCOP');

    fireEvent.click(within(rowOf('TETOCOP')).getByRole('button', { name: 'Xoá' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Xoá Voucher' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Xoá voucher' }));

    await waitFor(() => {
      expect(calls(fetchMock, 'DELETE', '/admin/platform-vouchers/v-scheduled')).toHaveLength(1);
    });
  });

  it('extends a used-up voucher by sending only the new total quantity', async () => {
    const { fetchMock } = mockApi();
    renderPage();
    await screen.findByText('FREESHIP');

    fireEvent.click(within(rowOf('FREESHIP')).getByRole('button', { name: 'Gia hạn' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Gia hạn Voucher' }));
    fireEvent.change(dialog.getByLabelText('Tổng số lượng'), { target: { value: '700' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(calls(fetchMock, 'PATCH', '/admin/platform-vouchers/v-exhausted')).toHaveLength(1);
    });
    expect(
      bodyOf(calls(fetchMock, 'PATCH', '/admin/platform-vouchers/v-exhausted')[0]),
    ).toStrictEqual({ usageLimit: 700 });
  });
});
