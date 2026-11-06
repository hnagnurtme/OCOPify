import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminCertificationsPage, AdminOperationsPage } from '@/features/admin-operations';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * Lane admin-operations, step 3b (plan/09 §3.3, §3.7, DR-0042 §3, §7). What is
 * checked here: each page reads the endpoint it should with the filter in the
 * URL, every DataTable state is reachable, the two pages reach each other
 * through the tabs, and the CSV export walks every page and writes a
 * BOM-prefixed file with the agreed name.
 *
 * Step 4.3a (Q32, Q34): the lock dialog requires a reason and posts it, the
 * lift button stays off before the seven-day floor, and a lift that could not
 * reopen the shop says why.
 */

const THRESHOLDS = { minSampleSize: 10, warningFromBps: 500, violationAboveBps: 1000 };
const WINDOW = { from: '2026-10-02T00:00:00.000Z', to: '2026-11-01T00:00:00.000Z' };

interface OperationRowFixture {
  vendorId: string;
  vendorName: string;
  totalSubOrders: number;
  cancelledSubOrders: number;
  cancellationRateBps: number;
  disciplineLevel: string;
  activeSuspension?: { id: string; startsAt: string; minLiftedAt: string } | null;
}

const OPERATION_ROWS: OperationRowFixture[] = [
  {
    vendorId: 'v-1',
    vendorName: 'HTX Chè Mộc Châu',
    totalSubOrders: 156,
    cancelledSubOrders: 3,
    cancellationRateBps: 192,
    disciplineLevel: 'NORMAL',
  },
  {
    vendorId: 'v-2',
    vendorName: 'HTX Lúa Vàng ST25',
    totalSubOrders: 67,
    cancelledSubOrders: 9,
    cancellationRateBps: 1343,
    disciplineLevel: 'VIOLATION',
  },
];

function operationsEnvelope(rows: readonly OperationRowFixture[]) {
  return {
    data: rows.map((row) => ({
      ...row,
      operationalStatus: row.activeSuspension ? 'OFFLINE' : 'READY_FOR_SALE',
      isActive: true,
      activeSuspension: row.activeSuspension ?? null,
    })),
    meta: {
      page: 1,
      limit: 20,
      total: rows.length,
      totalPages: rows.length === 0 ? 0 : 1,
      windowDays: 30,
      window: WINDOW,
      thresholds: THRESHOLDS,
    },
  };
}

const OPERATIONS_STATS = {
  data: {
    windowDays: 30,
    window: WINDOW,
    thresholds: THRESHOLDS,
    total: 2,
    counts: { NORMAL: 1, WARNING: 0, VIOLATION: 1, INSUFFICIENT_DATA: 0 },
  },
};

function certificationRow(index: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `cert-${String(index)}`,
    kind: 'PRODUCT_OCOP',
    certificateNumber: `OCOP-HG-3S-${String(index).padStart(4, '0')}`,
    issuingAuthority: 'UBND tỉnh Hòa Bình',
    expiresAt: '2026-09-30T00:00:00.000Z',
    daysRemaining: -32,
    validityState: 'EXPIRED',
    vendor: { id: 'v-9', name: 'HTX Cam Cao Phong' },
    product: { id: `p-${String(index)}`, name: `Cam Cao Phong ${String(index)}`, starRating: 3 },
    hiddenProductCount: 1,
    ...overrides,
  };
}

const CERTIFICATION_STATS = {
  data: {
    expiredCount: 18,
    expiringWithin30Days: 36,
    expiringWithin60Days: 40,
    expiringWithin90Days: 52,
    hiddenProductCount: 57,
  },
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function problemJson(status: number): Response {
  return new Response(
    JSON.stringify({ status, title: 'Error', detail: 'Nổ', code: 'ERROR', traceId: 't' }),
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

interface MockOptions {
  operations?: readonly OperationRowFixture[];
  operationsFail?: boolean;
  operationsHang?: boolean;
  /** Certificate pages by page number; a missing page answers empty. */
  certificationPages?: Record<number, ReturnType<typeof certificationRow>[]>;
  certificationTotal?: number;
  certificationsFail?: boolean;
  /** Answer to `DELETE …/suspension`; defaults to a lift that reopened the shop. */
  liftResult?: { reopened: boolean; reopenBlockedReason: string | null };
}

const SUSPENSION = {
  id: 's-1',
  vendorId: 'v-2',
  reason: 'Tỷ lệ huỷ vượt ngưỡng',
  source: 'MANUAL',
  startsAt: '2026-11-01T03:00:00.000Z',
  minLiftedAt: '2026-11-08T03:00:00.000Z',
  liftedAt: null,
  liftNote: null,
  createdAt: '2026-11-01T03:00:00.000Z',
};

function mockApi(options: MockOptions = {}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const parsed = new URL(url, 'http://localhost');

    if (parsed.pathname.endsWith('/suspension')) {
      if (init?.method === 'POST') return json({ data: SUSPENSION }, 201);
      if (init?.method === 'DELETE') {
        const lift = options.liftResult ?? { reopened: true, reopenBlockedReason: null };
        return json({
          data: {
            suspension: { ...SUSPENSION, liftedAt: '2026-11-09T03:00:00.000Z' },
            operationalStatus: lift.reopened ? 'READY_FOR_SALE' : 'OFFLINE',
            ...lift,
          },
        });
      }
    }

    if (parsed.pathname.endsWith('/admin/vendor-operations/stats')) return json(OPERATIONS_STATS);
    if (parsed.pathname.endsWith('/admin/vendor-operations')) {
      if (options.operationsHang === true) return new Promise<Response>(() => undefined);
      if (options.operationsFail === true) return problemJson(500);
      return json(operationsEnvelope(options.operations ?? OPERATION_ROWS));
    }
    if (parsed.pathname.endsWith('/admin/certification-expiries/stats')) {
      return json(CERTIFICATION_STATS);
    }
    if (parsed.pathname.endsWith('/admin/certification-expiries')) {
      if (options.certificationsFail === true) return problemJson(500);
      const pages = options.certificationPages ?? { 1: [certificationRow(1)] };
      const page = Number(parsed.searchParams.get('page') ?? '1');
      const limit = Number(parsed.searchParams.get('limit') ?? '20');
      const total =
        options.certificationTotal ?? Object.values(pages).reduce((sum, p) => sum + p.length, 0);
      return json({
        data: pages[page] ?? [],
        meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
      });
    }

    throw new Error(`Unmocked GET ${url}`);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock };
}

function urlsFor(fetchMock: ReturnType<typeof mockApi>['fetchMock'], path: string): URL[] {
  return fetchMock.mock.calls
    .map((call) => new URL(call[0], 'http://localhost'))
    .filter((url) => url.pathname.endsWith(path));
}

/** jsdom's `Blob` has no `arrayBuffer()`; `FileReader` it does have. */
function readBlob(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new Error('Expected an ArrayBuffer'));
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('Could not read the blob'));
    };
    reader.readAsArrayBuffer(blob);
  });
}

function LocationProbe(): ReactElement {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderAt(route: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>
            <Routes>
              <Route path="/admin/operations" element={<AdminOperationsPage />} />
              <Route
                path="/admin/operations/certifications"
                element={<AdminCertificationsPage />}
              />
            </Routes>
            <LocationProbe />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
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
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('AdminOperationsPage', () => {
  it('shows each shop with its rate, level and the thresholds read from the API', async () => {
    mockApi();
    renderAt('/admin/operations');

    expect(await screen.findByText('HTX Chè Mộc Châu')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Giám sát tỷ lệ hủy đơn do lỗi người bán' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Chu kỳ 30 ngày gần nhất • Ngưỡng cảnh báo: 5% • Ngưỡng phạt: 10%'),
    ).toBeInTheDocument();
    // Q33: the note states the shop-caused definition, not the old provisional count.
    expect(screen.getByText('Chỉ tính đơn huỷ do HTX')).toBeInTheDocument();
    expect(screen.queryByText('Tạm tính mọi đơn huỷ sau thanh toán')).not.toBeInTheDocument();

    const violation = screen.getByText('HTX Lúa Vàng ST25').closest('tr');
    expect(violation).not.toBeNull();
    const row = within(violation as HTMLElement);
    expect(row.getByText('Vi phạm')).toBeInTheDocument();
    expect(row.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1343');
  });

  it('shows "Khóa gian hàng" on violation rows only, and it can be pressed', async () => {
    mockApi();
    renderAt('/admin/operations');
    await screen.findByText('HTX Chè Mộc Châu');

    const locks = screen.getAllByRole('button', { name: /Khóa gian hàng/ });
    expect(locks).toHaveLength(1);
    expect(locks[0]).toBeEnabled();
  });

  it('marks the table busy while the first page loads', async () => {
    mockApi({ operationsHang: true });
    renderAt('/admin/operations');

    await waitFor(() => {
      expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
    });
  });

  it('says there is no shop yet when the unfiltered list is empty', async () => {
    mockApi({ operations: [] });
    renderAt('/admin/operations');

    expect(await screen.findByText('Chưa có HTX nào đang bán')).toBeInTheDocument();
  });

  it('offers a retry when the list fails', async () => {
    const { fetchMock } = mockApi({ operationsFail: true });
    renderAt('/admin/operations');

    expect(await screen.findByText('Không tải được bảng vận hành')).toBeInTheDocument();
    const before = urlsFor(fetchMock, '/admin/vendor-operations').length;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => {
      expect(urlsFor(fetchMock, '/admin/vendor-operations').length).toBeGreaterThan(before);
    });
  });

  it('sends the level filter to the API and keeps it in the URL', async () => {
    const { fetchMock } = mockApi();
    renderAt('/admin/operations');
    await screen.findByText('HTX Chè Mộc Châu');

    fireEvent.change(screen.getByRole('combobox', { name: 'Mức kỷ luật' }), {
      target: { value: 'VIOLATION' },
    });

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('level=VIOLATION');
    });
    await waitFor(() => {
      expect(
        urlsFor(fetchMock, '/admin/vendor-operations').some(
          (url) => url.searchParams.get('level') === 'VIOLATION',
        ),
      ).toBe(true);
    });
  });

  it('reaches the certification monitor through its tab', async () => {
    mockApi();
    renderAt('/admin/operations');
    await screen.findByText('HTX Chè Mộc Châu');

    fireEvent.click(screen.getByRole('tab', { name: 'Chứng nhận hết hạn' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/admin/operations/certifications');
    });
  });
});

describe('AdminOperationsPage — shop suspension', () => {
  const LOCKED_ROW: OperationRowFixture = {
    ...OPERATION_ROWS[1]!,
    activeSuspension: {
      id: 's-1',
      startsAt: '2026-11-01T03:00:00.000Z',
      minLiftedAt: '2026-11-08T03:00:00.000Z',
    },
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  function bodyOf(call: [string, (RequestInit | undefined)?] | undefined): unknown {
    const body = call?.[1]?.body;
    return typeof body === 'string' ? JSON.parse(body) : undefined;
  }

  function suspensionCalls(fetchMock: ReturnType<typeof mockApi>['fetchMock'], method: string) {
    return fetchMock.mock.calls.filter(
      (call) => call[0].endsWith('/admin/vendors/v-2/suspension') && call[1]?.method === method,
    );
  }

  it('opens the lock dialog with the Figma wording and requires a reason', async () => {
    const { fetchMock } = mockApi();
    renderAt('/admin/operations');
    await screen.findByText('HTX Chè Mộc Châu');

    fireEvent.click(screen.getByRole('button', { name: 'Khóa gian hàng HTX Lúa Vàng ST25' }));

    const dialog = within(await screen.findByRole('dialog', { name: 'Xác nhận khóa gian hàng' }));
    expect(dialog.getByText('HTX Lúa Vàng ST25')).toBeInTheDocument();
    expect(dialog.getByText('13,4% (vượt ngưỡng 10%)')).toBeInTheDocument();
    expect(dialog.getByText('9 / 67 đơn trong 30 ngày')).toBeInTheDocument();
    expect(dialog.getByText('Gửi thông báo cho Chủ nhiệm HTX')).toBeInTheDocument();
    expect(dialog.getByText(/tối thiểu 07 ngày/)).toBeInTheDocument();
    expect(dialog.queryByText(/Zalo/)).toBeNull();

    fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận khoá' }));
    expect(await dialog.findByText('Nhập lý do khóa gian hàng')).toBeInTheDocument();
    expect(suspensionCalls(fetchMock, 'POST')).toHaveLength(0);
  });

  it('posts the trimmed reason and closes on success', async () => {
    const { fetchMock } = mockApi();
    renderAt('/admin/operations');
    await screen.findByText('HTX Chè Mộc Châu');

    fireEvent.click(screen.getByRole('button', { name: 'Khóa gian hàng HTX Lúa Vàng ST25' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Xác nhận khóa gian hàng' }));
    fireEvent.change(dialog.getByLabelText(/Lý do khóa/), {
      target: { value: '  Tỷ lệ huỷ vượt ngưỡng  ' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận khoá' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const posts = suspensionCalls(fetchMock, 'POST');
    expect(posts).toHaveLength(1);
    expect(bodyOf(posts[0])).toEqual({ reason: 'Tỷ lệ huỷ vượt ngưỡng' });
    expect(await screen.findByText('Đã khóa gian hàng HTX Lúa Vàng ST25')).toBeInTheDocument();
  });

  it('shows a locked shop as "Đã khóa" with the lift off until the floor, date printed', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-05T00:00:00.000Z') });
    mockApi({ operations: [OPERATION_ROWS[0]!, LOCKED_ROW] });
    renderAt('/admin/operations');
    await screen.findByText('HTX Chè Mộc Châu');

    const row = within(screen.getByText('HTX Lúa Vàng ST25').closest('tr') as HTMLElement);
    expect(row.getByText('Đã khóa')).toBeInTheDocument();
    expect(row.queryByRole('button', { name: /Khóa gian hàng/ })).toBeNull();
    const liftButton = row.getByRole('button', { name: 'Gỡ khoá gian hàng HTX Lúa Vàng ST25' });
    expect(liftButton).toBeDisabled();
    expect(row.getByText('Gỡ được từ 10:00 08/11/2026')).toBeInTheDocument();
  });

  it('lifts after the floor and says why when the shop could not reopen', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-09T00:00:00.000Z') });
    const { fetchMock } = mockApi({
      operations: [OPERATION_ROWS[0]!, LOCKED_ROW],
      liftResult: { reopened: false, reopenBlockedReason: 'Thiếu logo gian hàng' },
    });
    renderAt('/admin/operations');
    await screen.findByText('HTX Chè Mộc Châu');

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ khoá gian hàng HTX Lúa Vàng ST25' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Gỡ khoá gian hàng' }));
    fireEvent.change(dialog.getByLabelText('Ghi chú gỡ khoá'), {
      target: { value: 'Đã khắc phục' },
    });
    fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận gỡ khoá' }));

    expect(await screen.findByText('Thiếu logo gian hàng')).toBeInTheDocument();
    expect(
      screen.getByText('Đã gỡ khoá HTX Lúa Vàng ST25 nhưng chưa mở bán lại'),
    ).toBeInTheDocument();
    const deletes = suspensionCalls(fetchMock, 'DELETE');
    expect(deletes).toHaveLength(1);
    expect(bodyOf(deletes[0])).toEqual({ note: 'Đã khắc phục' });
  });
});

describe('AdminCertificationsPage', () => {
  it('shows the KPI tiles and the expired band from the stats endpoint', async () => {
    mockApi();
    renderAt('/admin/operations/certifications');

    expect(await screen.findByText('18 chứng nhận đã hết hạn')).toBeInTheDocument();
    expect(screen.getByText('Hết hạn trong 30 ngày')).toBeInTheDocument();
    expect(screen.getByText('36')).toBeInTheDocument();
    expect(screen.getByText('40 trong 60 ngày · 52 trong 90 ngày')).toBeInTheDocument();
    expect(screen.getByText('57')).toBeInTheDocument();
  });

  it('asks for 90 days by default and for 30 once that window is picked', async () => {
    const { fetchMock } = mockApi();
    renderAt('/admin/operations/certifications');
    await screen.findByText('OCOP-HG-3S-0001');

    expect(
      urlsFor(fetchMock, '/admin/certification-expiries')[0]?.searchParams.get('withinDays'),
    ).toBe('90');

    fireEvent.click(screen.getByRole('button', { name: '30 ngày tới' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('within=30');
    });
    await waitFor(() => {
      expect(
        urlsFor(fetchMock, '/admin/certification-expiries').some(
          (url) => url.searchParams.get('withinDays') === '30',
        ),
      ).toBe(true);
    });
  });

  it('opens the detail card of the chosen row under the table', async () => {
    mockApi();
    renderAt('/admin/operations/certifications');
    await screen.findByText('OCOP-HG-3S-0001');

    fireEvent.click(screen.getByRole('link', { name: 'Chi tiết chứng nhận OCOP-HG-3S-0001' }));

    const heading = await screen.findByRole('heading', { name: 'OCOP-HG-3S-0001' });
    const section = heading.closest('section');
    if (section === null) throw new Error('The detail card is not a section');
    const card = within(section);
    expect(card.getByText('UBND tỉnh Hòa Bình')).toBeInTheDocument();
    expect(card.getByText('OCOP 3 sao')).toBeInTheDocument();
    expect(card.getByText('1 sản phẩm')).toBeInTheDocument();

    fireEvent.click(card.getByRole('button', { name: 'Đóng chi tiết chứng nhận' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'OCOP-HG-3S-0001' })).not.toBeInTheDocument();
    });
  });

  it('says nothing needs watching when the default list is empty', async () => {
    mockApi({ certificationPages: {} });
    renderAt('/admin/operations/certifications');

    expect(await screen.findByText('Không có chứng nhận nào cần theo dõi')).toBeInTheDocument();
  });

  it('offers to clear the filters when a filtered list is empty', async () => {
    mockApi({ certificationPages: {} });
    renderAt('/admin/operations/certifications?state=EXPIRED');

    expect(await screen.findByText('Không có chứng nhận khớp bộ lọc')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xoá bộ lọc' })).toBeInTheDocument();
  });

  it('shows the error state when the list fails', async () => {
    mockApi({ certificationsFail: true });
    renderAt('/admin/operations/certifications');

    expect(await screen.findByText('Không tải được danh sách chứng nhận')).toBeInTheDocument();
  });

  it('exports every page as a BOM-prefixed CSV named after today', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => certificationRow(index + 1));
    const secondPage = [certificationRow(101, { certificateNumber: '=HYPERLINK("x")' })];
    const { fetchMock } = mockApi({
      certificationPages: { 1: firstPage, 2: secondPage },
      certificationTotal: 101,
    });

    const blobs: Blob[] = [];
    // jsdom has neither; the page only needs them to exist.
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: (blob: Blob) => {
        blobs.push(blob);
        return 'blob:certifications';
      },
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
    const downloads: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });

    renderAt('/admin/operations/certifications?kind=PRODUCT_OCOP');
    await screen.findByText('OCOP-HG-3S-0001');

    fireEvent.click(screen.getByRole('button', { name: 'Xuất danh sách' }));

    expect(await screen.findByText('Đã xuất 101 chứng nhận ra tệp CSV.')).toBeInTheDocument();

    const exportCalls = urlsFor(fetchMock, '/admin/certification-expiries').filter(
      (url) => url.searchParams.get('limit') === '100',
    );
    expect(exportCalls.map((url) => url.searchParams.get('page'))).toEqual(['1', '2']);
    expect(exportCalls.every((url) => url.searchParams.get('kind') === 'PRODUCT_OCOP')).toBe(true);

    expect(downloads).toHaveLength(1);
    expect(downloads[0]).toMatch(/^chung-nhan-het-han-\d{8}\.csv$/);

    const blob = blobs[0];
    if (blob === undefined) throw new Error('No file was handed to the browser');
    const bytes = new Uint8Array(await readBlob(blob));
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    const text = new TextDecoder().decode(bytes.slice(3));
    const lines = text.trimEnd().split('\r\n');
    expect(lines).toHaveLength(102);
    expect(lines[0]).toContain('Số chứng nhận');
    // A formula typed by a shop stays text when the file is opened.
    expect(lines[101]).toContain(`"'=HYPERLINK(""x"")"`);

    click.mockRestore();
  });
});
