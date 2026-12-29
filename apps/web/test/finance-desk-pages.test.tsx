import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { FinanceEscrowPage, FinanceOverviewPage, FinanceRefundsPage } from '@/features/finance';
import { remainingHold } from '@/features/finance/format';
import { resolveFinancePeriod } from '@/features/finance/period';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import i18n from '@/lib/i18n';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * Lane finance, steps 1b and 2a (plan/10 §2.2, DR-0045). What is checked here:
 * each page reads its own `finance/*` endpoint with the filter in the URL, the
 * period becomes from/to in Vietnam time, and the parts that wait for Pha 3
 * say so instead of drawing invented figures.
 */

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

const SUMMARY = {
  currencyCode: 'VND',
  current: { transactionVolumeMinor: 125_000_000, serviceRevenueMinor: 9_000_000 },
  previous: { transactionVolumeMinor: 100_000_000, serviceRevenueMinor: 10_000_000 },
  escrow: { heldMinor: 45_000_000, heldCount: 1240, frozenMinor: 450_000, frozenCount: 1 },
  payoutForecast: { amountMinor: 38_000_000, subOrderCount: 80, vendorCount: 45 },
  queue: { openRefundCount: 12, vendorsMissingTaxIdCount: 5 },
  recentActivity: [
    {
      id: 'e1',
      entryType: 'ESCROW_RELEASE_TO_VENDOR',
      direction: 'DEBIT',
      amountMinor: 1_250_000,
      occurredAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
      subOrderCode: 'SO-8892',
      vendor: { id: 'v1', name: 'HTX Suối Giàng' },
    },
    {
      id: 'e2',
      entryType: 'PAYMENT_IN_ESCROW',
      direction: 'CREDIT',
      amountMinor: 150_000,
      occurredAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      subOrderCode: null,
      vendor: null,
    },
  ],
};

function flowPoints(empty: boolean) {
  return Array.from({ length: 7 }, (_, index) => ({
    day: `2026-11-0${String(index + 1)}`,
    inflowMinor: empty ? 0 : 1_000_000 * (index + 1),
    releasedMinor: empty ? 0 : 500_000,
  }));
}

interface MockOptions {
  summaryFails?: boolean;
  emptyFlow?: boolean;
  emptyQueue?: boolean;
  emptyList?: boolean;
  listFails?: boolean;
}

const IN_TWO_DAYS = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000).toISOString();

const ESCROW_ROWS = [
  {
    subOrderId: 's1',
    subOrderCode: 'SO-8892',
    orderCode: 'OD-8892',
    vendor: { id: 'v1', name: 'HTX Mộc Châu' },
    payableMinor: 450_000,
    status: 'DELIVERED',
    escrowStatus: 'HOLDING',
    payoutStatus: 'HOLDING',
    deliveredAt: '2026-10-12T03:30:00.000Z',
    escrowReleaseAt: IN_TWO_DAYS,
    holdSource: null,
    holdReason: null,
  },
  {
    subOrderId: 's2',
    subOrderCode: 'SO-8885',
    orderCode: 'OD-8885',
    vendor: { id: 'v2', name: 'HTX Hưng Yên' },
    payableMinor: 850_000,
    status: 'DISPUTED',
    escrowStatus: 'FROZEN',
    payoutStatus: 'ON_HOLD',
    deliveredAt: '2026-10-11T02:15:00.000Z',
    escrowReleaseAt: null,
    holdSource: 'OTHER',
    holdReason: null,
  },
  {
    subOrderId: 's3',
    subOrderCode: 'SO-8870',
    orderCode: 'OD-8870',
    vendor: { id: 'v3', name: 'HTX Đà Lạt' },
    payableMinor: 320_000,
    status: 'COMPLETED',
    escrowStatus: 'RELEASED',
    payoutStatus: 'ELIGIBLE',
    deliveredAt: '2026-10-10T07:20:00.000Z',
    escrowReleaseAt: '2026-10-13T07:20:00.000Z',
    holdSource: null,
    holdReason: null,
  },
];

const RTO_ROWS = [
  {
    shipmentId: 'sh1',
    trackingCode: 'VN-RTO-1',
    carrierCode: 'MOCK',
    subOrderCode: 'SO-7001',
    orderCode: 'OD-7001',
    vendor: { id: 'v1', name: 'HTX Mộc Châu' },
    outboundFeeMinor: 25_000,
    returnFeeMinor: 0,
    chargeMinor: 25_000,
    assessmentStatus: null,
    isVendorLiable: true,
    debtRecordedAt: null,
    debtAmountMinor: null,
    returnedAt: '2026-11-01T00:00:00.000Z',
  },
  {
    shipmentId: 'sh2',
    trackingCode: 'VN-RTO-2',
    carrierCode: 'MOCK',
    subOrderCode: 'SO-7002',
    orderCode: 'OD-7002',
    vendor: { id: 'v2', name: 'HTX Hưng Yên' },
    outboundFeeMinor: 30_000,
    returnFeeMinor: 30_000,
    chargeMinor: 30_000,
    assessmentStatus: 'CARRIER_FAULT',
    isVendorLiable: false,
    debtRecordedAt: null,
    debtAmountMinor: null,
    returnedAt: '2026-11-02T00:00:00.000Z',
  },
];

const REFUND_ROWS = [
  {
    id: 'r1',
    refundCode: 'RF-8112',
    orderCode: 'OD-8112',
    subOrderCode: 'SO-8112',
    vendor: { id: 'v1', name: 'HTX Mộc Châu' },
    amountMinor: 120_000,
    reason: 'QUALITY_DISPUTE',
    status: 'PROCESSING',
    waitingOn: 'VENDOR_RECEIPT',
    isReturnRequired: false,
    destinationType: 'ORIGINAL_PAYMENT',
    notes: 'Sản phẩm hư hỏng một phần',
    createdAt: '2026-11-05T03:00:00.000Z',
    processedAt: null,
    refundScope: 'FULL',
    prorataBasisMinor: null,
    vendorBorneMinor: null,
    platformBorneMinor: null,
    commissionRateBps: 800,
    subOrderPayableMinor: 500_000,
  },
  {
    id: 'r2',
    refundCode: 'RF-8095',
    orderCode: 'OD-8095',
    subOrderCode: null,
    vendor: null,
    amountMinor: 65_000,
    reason: 'USER_CANCEL',
    status: 'SUCCEEDED',
    waitingOn: null,
    isReturnRequired: false,
    destinationType: 'ORIGINAL_PAYMENT',
    notes: null,
    createdAt: '2026-11-04T03:00:00.000Z',
    processedAt: '2026-11-04T04:00:00.000Z',
    refundScope: 'FULL',
    prorataBasisMinor: null,
    vendorBorneMinor: null,
    platformBorneMinor: null,
    commissionRateBps: null,
    subOrderPayableMinor: null,
  },
];

function pageOf<T>(rows: readonly T[]) {
  return {
    data: rows,
    meta: { page: 1, limit: 20, total: rows.length, totalPages: rows.length === 0 ? 0 : 1 },
  };
}

function mockApi(options: MockOptions = {}) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    await Promise.resolve();
    const query = new URL(url, 'http://localhost').searchParams;

    if (url.includes('/freeze')) {
      return json({
        data: { ...ESCROW_ROWS[0], escrowStatus: 'FROZEN', holdSource: 'FINANCE', holdReason: 'x' },
      });
    }
    if (url.includes('/allocation')) {
      return json({
        data: { ...REFUND_ROWS[0], vendorBorneMinor: 110_400, platformBorneMinor: 9_600 },
      });
    }
    if (url.includes('/finance/rto-charges/') && init?.method === 'POST') {
      return json({ data: { ...RTO_ROWS[0], debtRecordedAt: '2026-11-06T00:00:00.000Z' } });
    }
    if (url.includes('/finance/rto-charges')) {
      return json(pageOf(RTO_ROWS));
    }

    if (url.includes('/finance/summary')) {
      if (options.summaryFails === true) return problemJson(500);
      return json({
        data: {
          ...SUMMARY,
          period: { from: query.get('from'), to: query.get('to') },
          previousPeriod: { from: query.get('from'), to: query.get('to') },
          queue:
            options.emptyQueue === true
              ? { openRefundCount: 0, vendorsMissingTaxIdCount: 0 }
              : SUMMARY.queue,
        },
      });
    }

    if (url.includes('/finance/escrow-flow')) {
      return json({
        data: {
          currencyCode: 'VND',
          timeZone: 'Asia/Ho_Chi_Minh',
          days: 7,
          points: flowPoints(options.emptyFlow === true),
        },
      });
    }

    if (url.includes('/finance/refunds')) {
      if (options.listFails === true) return problemJson(500);
      return json(pageOf(options.emptyList === true ? [] : REFUND_ROWS));
    }

    if (url.includes('/finance/escrow')) {
      if (options.listFails === true) return problemJson(500);
      return json(pageOf(options.emptyList === true ? [] : ESCROW_ROWS));
    }

    throw new Error(`Unmocked ${url}`);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock };
}

function LocationProbe(): ReactElement {
  const location = useLocation();
  return <output data-testid="search">{location.search}</output>;
}

function renderAt(page: ReactElement, route: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>
            {page}
            <LocationProbe />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function bodyOf(fetchMock: ReturnType<typeof vi.fn>, fragment: string): unknown {
  const call = fetchMock.mock.calls.find(([url]) => String(url).includes(fragment));
  const body = (call?.[1] as RequestInit | undefined)?.body;
  return typeof body === 'string' ? JSON.parse(body) : undefined;
}

function calledUrls(fetchMock: ReturnType<typeof vi.fn>, fragment: string): URL[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.includes(fragment))
    .map((url) => new URL(url, 'http://localhost'));
}

beforeEach(async () => {
  resetHttpClientForTests();
  await i18n.changeLanguage('vi');
  setTokenProvider(() => 'token');
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 'token',
    user: makeUser({ id: 'finance-1', role: 'PLATFORM_ADMIN' }),
    sessionContext: makeSessionContext({ platformDesk: 'FINANCE' }),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('finance helpers', () => {
  it('starts this month at Vietnam midnight, not UTC midnight', () => {
    // 2026-11-01T01:00+07:00 is still 31 October in UTC.
    expect(resolveFinancePeriod('this-month', new Date('2026-10-31T18:00:00.000Z'))).toEqual({
      from: '2026-10-31T17:00:00.000Z',
      to: '2026-11-01T17:00:00.000Z',
    });
  });

  it('rounds the remaining hold down to days, then hours, and stops at the deadline', () => {
    const now = new Date('2026-11-06T00:00:00.000Z');
    expect(remainingHold('2026-11-08T05:00:00.000Z', now)).toEqual({ unit: 'day', count: 2 });
    expect(remainingHold('2026-11-06T05:30:00.000Z', now)).toEqual({ unit: 'hour', count: 5 });
    expect(remainingHold('2026-11-05T00:00:00.000Z', now)).toBeNull();
  });
});

describe('FinanceOverviewPage', () => {
  it('renders the four Figma tiles with chips against the previous period', async () => {
    mockApi();
    renderAt(<FinanceOverviewPage />, '/finance');

    expect(await screen.findByText('Tổng giá trị giao dịch')).toBeInTheDocument();
    expect(screen.getByText('Số dư Ký quỹ (Escrow)')).toBeInTheDocument();
    expect(screen.getByText('Dự chi Giải ngân')).toBeInTheDocument();
    expect(screen.getByText('Doanh thu Dịch vụ')).toBeInTheDocument();

    // Amounts are written out in full, never "125 Tr ₫".
    expect(await screen.findByText(/^125\.000\.000\s?₫$/)).toBeInTheDocument();

    // 100M → 125M is good; 10M → 9M of revenue is not.
    expect((await screen.findByText(/\+25\s?%/)).className).toContain('success');
    expect(screen.getByText(/-10\s?%/).className).toContain('destructive');
    expect(screen.getByText('1.240')).toBeInTheDocument();
    expect(screen.getByText(/đang đóng băng/)).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
  });

  it('sends the period as from/to in Vietnam time and switches it through the URL', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinanceOverviewPage />, '/finance');

    await screen.findByText('1.240');
    const expected = resolveFinancePeriod('this-month', new Date());
    expect(calledUrls(fetchMock, '/finance/summary')[0]?.searchParams.get('from')).toBe(
      expected.from,
    );
    expect(calledUrls(fetchMock, '/finance/escrow-flow')[0]?.searchParams.get('days')).toBe('7');

    fireEvent.change(screen.getByLabelText('Kỳ báo cáo'), { target: { value: 'last-month' } });

    expect(screen.getByTestId('search')).toHaveTextContent('?period=last-month');
    const lastMonth = resolveFinancePeriod('last-month', new Date());
    await waitFor(() => {
      expect(calledUrls(fetchMock, '/finance/summary').at(-1)?.searchParams.get('to')).toBe(
        lastMonth.to,
      );
    });
  });

  it('charts money in and money released over seven days', async () => {
    mockApi();
    renderAt(<FinanceOverviewPage />, '/finance');

    const chart = await screen.findByRole('figure', {
      name: 'Tiền vào ký quỹ và tiền giải ngân theo ngày',
    });
    expect(within(chart).getAllByText('Tiền vào Ký quỹ').length).toBeGreaterThan(0);
    expect(within(chart).getAllByText('Tiền Mở khóa/Giải ngân').length).toBeGreaterThan(0);
    expect(within(chart).getByText(/^7\.000\.000\s?₫$/)).toBeInTheDocument();
  });

  it('says so when no money moved instead of drawing empty bars', async () => {
    mockApi({ emptyFlow: true });
    renderAt(<FinanceOverviewPage />, '/finance');

    expect(
      await screen.findByText('Chưa có dòng tiền ký quỹ nào trong 7 ngày qua.'),
    ).toBeInTheDocument();
  });

  it('lists the queue rows with links to their pages, and the latest ledger entries', async () => {
    mockApi();
    renderAt(<FinanceOverviewPage />, '/finance');

    expect(await screen.findByText('12 hồ sơ bồi hoàn đang chờ xử lý')).toBeInTheDocument();
    expect(screen.queryByText(/SLA/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xử lý ngay' })).toHaveAttribute(
      'href',
      '/finance/refunds?status=PENDING',
    );
    expect(screen.getByRole('link', { name: 'Kiểm tra ngay' })).toHaveAttribute(
      'href',
      '/finance/tax',
    );

    expect(screen.getByText(/Giải ngân 1\.250\.000\s?₫ về HTX Suối Giàng/)).toBeInTheDocument();
    expect(screen.getByText(/SO-8892/)).toBeInTheDocument();
  });

  it('shows a quiet line when nothing waits, and an alert when the summary fails', async () => {
    mockApi({ emptyQueue: true });
    renderAt(<FinanceOverviewPage />, '/finance');
    expect(await screen.findByText('Không có việc nào đang chờ xử lý.')).toBeInTheDocument();
    cleanup();

    mockApi({ summaryFails: true });
    renderAt(<FinanceOverviewPage />, '/finance');
    expect(
      await screen.findByText('Không tải được số liệu tổng quan. Tải lại trang để thử lại.'),
    ).toBeInTheDocument();
  });
});

describe('FinanceEscrowPage', () => {
  it('lists sub-orders with the Figma columns and a cash status per row', async () => {
    mockApi();
    renderAt(<FinanceEscrowPage />, '/finance/escrow');

    expect(await screen.findByText('SO-8892')).toBeInTheDocument();
    expect(screen.getByText('Đơn OD-8892')).toBeInTheDocument();
    expect(screen.getByText('HTX Mộc Châu')).toBeInTheDocument();
    expect(screen.getByText('450.000')).toBeInTheDocument();
    expect(screen.getAllByText('Đang tạm giữ').length).toBeGreaterThan(0);
    expect(screen.getByText('còn 2 ngày')).toBeInTheDocument();
    // Frozen: the hold column says so, the status chip is danger.
    expect(screen.getByText('Đang đóng băng')).toBeInTheDocument();
    expect(screen.getByText('Đủ ĐK giải ngân')).toBeInTheDocument();
    // Q50: freeze is offered on the held row only; a dispute freeze is not the desk's to lift,
    // and early release stays out of this wave.
    expect(screen.getAllByRole('button', { name: 'Phong tỏa' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Mở phong tỏa' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nghiệm thu/ })).not.toBeInTheDocument();
    expect(screen.getByText('Do tranh chấp hoặc hoàn tiền')).toBeInTheDocument();
  });

  it('freezes a held escrow with a reason (Q50)', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinanceEscrowPage />, '/finance/escrow');

    fireEvent.click(await screen.findByRole('button', { name: 'Phong tỏa' }));
    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Phong tỏa' });
    expect(confirm).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText(/Lý do/), {
      target: { value: 'Nghi giao dịch bất thường' },
    });
    fireEvent.click(confirm);

    await waitFor(() => {
      expect(calledUrls(fetchMock, '/finance/escrow/s1/freeze')).toHaveLength(1);
    });
    expect(bodyOf(fetchMock, '/freeze')).toEqual({ reason: 'Nghi giao dịch bất thường' });
  });

  it('sends search, status and page from the URL', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinanceEscrowPage />, '/finance/escrow?escrowStatus=FROZEN&q=SO-88&page=2');

    await screen.findByText('SO-8892');
    const call = calledUrls(fetchMock, '/finance/escrow')[0];
    expect(call?.searchParams.get('escrowStatus')).toBe('FROZEN');
    expect(call?.searchParams.get('q')).toBe('SO-88');
    expect(call?.searchParams.get('page')).toBe('2');

    fireEvent.change(screen.getByLabelText('Lọc theo trạng thái ký quỹ'), {
      target: { value: 'HOLDING' },
    });
    expect(screen.getByTestId('search')).toHaveTextContent('escrowStatus=HOLDING');
    expect(screen.getByTestId('search')).not.toHaveTextContent('page=2');
  });

  it('has an empty state and an error state', async () => {
    mockApi({ emptyList: true });
    renderAt(<FinanceEscrowPage />, '/finance/escrow');
    expect(await screen.findByText('Chưa có khoản ký quỹ nào')).toBeInTheDocument();
    cleanup();

    mockApi({ listFails: true });
    renderAt(<FinanceEscrowPage />, '/finance/escrow');
    expect(await screen.findByText('Không tải được danh sách ký quỹ')).toBeInTheDocument();
  });
});

describe('FinanceRefundsPage', () => {
  it('lists refunds with reason, cause, amount and status, and no approve button', async () => {
    mockApi();
    renderAt(<FinanceRefundsPage />, '/finance/refunds');

    expect(await screen.findByText('RF-8112')).toBeInTheDocument();
    expect(screen.getByText('Đơn SO-8112')).toBeInTheDocument();
    expect(screen.getByText('Đơn OD-8095')).toBeInTheDocument();
    expect(screen.getAllByText('Khiếu nại chất lượng').length).toBeGreaterThan(0);
    expect(screen.getByText('Sản phẩm hư hỏng một phần')).toBeInTheDocument();
    expect(screen.getByText('120.000')).toBeInTheDocument();
    // An open refund names the step it waits for; a settled one keeps its status.
    expect(screen.getByText('Chờ gian hàng xác nhận')).toBeInTheDocument();
    expect(screen.getAllByText('Đã hoàn tiền').length).toBeGreaterThan(0);
    // Deciding a refund belongs to the dispute desk (DR-0043); the desk only allocates.
    expect(screen.queryByRole('button', { name: /Chấp thuận/ })).not.toBeInTheDocument();
    expect(screen.getAllByText('Bồi hoàn toàn phần').length).toBeGreaterThan(0);
    // RF-8095 has no sub-order: nothing to allocate against.
    expect(screen.getAllByRole('button', { name: 'Phân bổ' })).toHaveLength(1);
  });

  it('allocates a partial refund pro-rata on the real commission rate (4d, Q56)', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinanceRefundsPage />, '/finance/refunds');

    fireEvent.click(await screen.findByRole('button', { name: 'Phân bổ' }));
    const dialog = await screen.findByRole('dialog');
    // 120 000 of a 500 000 sub-order at 8%: the platform gives back 9 600.
    expect(within(dialog).getByText(/9\.600/)).toBeInTheDocument();
    expect(within(dialog).getByText(/110\.400/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận phân bổ' }));

    await waitFor(() => {
      expect(calledUrls(fetchMock, '/finance/refunds/r1/allocation')).toHaveLength(1);
    });
    expect(bodyOf(fetchMock, '/allocation')).toEqual({ refundScope: 'PARTIAL' });
  });

  it('opens on the status in the URL and sends reason and status filters', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinanceRefundsPage />, '/finance/refunds?status=PENDING');

    await screen.findByText('RF-8112');
    expect(calledUrls(fetchMock, '/finance/refunds')[0]?.searchParams.get('status')).toBe(
      'PENDING',
    );

    fireEvent.change(screen.getByLabelText('Lọc theo lý do'), {
      target: { value: 'QUALITY_DISPUTE' },
    });
    await waitFor(() => {
      const last = calledUrls(fetchMock, '/finance/refunds').at(-1);
      expect(last?.searchParams.get('reason')).toBe('QUALITY_DISPUTE');
      expect(last?.searchParams.get('status')).toBe('PENDING');
    });
  });

  it('records the return-leg debt only for parcels the shop is liable for', async () => {
    const { fetchMock } = mockApi();
    renderAt(<FinanceRefundsPage />, '/finance/refunds?status=PENDING');

    // One table at a time: the returns are not even requested until their tab opens.
    expect(await screen.findByText('RF-8112')).toBeInTheDocument();
    expect(calledUrls(fetchMock, '/finance/rto-charges')).toHaveLength(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Hạch toán Đơn Chuyển Hoàn' }));
    expect(await screen.findByText('VN-RTO-1')).toBeInTheDocument();
    expect(screen.queryByText('RF-8112')).not.toBeInTheDocument();
    expect(screen.getByText('Không ghi nợ HTX')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ghi nhận công nợ' })).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận công nợ' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ghi nhận công nợ' }));

    await waitFor(() => {
      expect(calledUrls(fetchMock, '/finance/rto-charges/sh1/debt')).toHaveLength(1);
    });
  });

  it('has an empty state and an error state', async () => {
    mockApi({ emptyList: true });
    renderAt(<FinanceRefundsPage />, '/finance/refunds');
    expect(await screen.findByText('Chưa có hồ sơ bồi hoàn nào')).toBeInTheDocument();
    cleanup();

    mockApi({ listFails: true });
    renderAt(<FinanceRefundsPage />, '/finance/refunds');
    expect(await screen.findByText('Không tải được danh sách bồi hoàn')).toBeInTheDocument();
  });
});
