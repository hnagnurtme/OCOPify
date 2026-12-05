import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { AdminDashboardPage } from '@/features/admin-dashboard';
import { daysOf, resolveDashboardPeriod } from '@/features/admin-dashboard/period';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import i18n from '@/lib/i18n';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * "Tổng quan" of the platform admin (DR-0042 §1). What is checked here and
 * nowhere else: the period name in the URL becomes `from`/`to` in Vietnam
 * time, the cancellation chip is coloured by meaning rather than sign, the
 * chart reads the two new per-bucket counts, and every queue count comes from
 * its own owner endpoint.
 */

const TOTALS = {
  gmvMinor: 125_000_000,
  paidSubOrderCount: 100,
  cancelledSubOrderCount: 3,
  cancellationRateBps: 300,
  refundedSubOrderCount: 1,
  activeVendorCount: 45,
};

const PREVIOUS = {
  ...TOTALS,
  gmvMinor: 100_000_000,
  cancellationRateBps: 350,
  activeVendorCount: 40,
};

const ANALYTICS = {
  currencyCode: 'VND',
  period: { from: '2026-10-31T17:00:00.000Z', to: '2026-11-01T17:00:00.000Z' },
  previousPeriod: { from: '2026-10-30T17:00:00.000Z', to: '2026-10-31T17:00:00.000Z' },
  financials: {
    commissionMinor: 10_000_000,
    previousCommissionMinor: 8_000_000,
    currentAovMinor: 1_250_000,
    previousAovMinor: 1_000_000,
    escrowHoldingMinor: 18_000_000,
    escrowFrozenMinor: 2_000_000,
  },
  categoryBreakdown: [
    {
      categoryId: 'cat-tea',
      categoryName: 'Trà & Đồ uống',
      gmvMinor: 75_000_000,
      gmvShareBps: 6000,
      quantitySold: 300,
      orderCount: 60,
    },
    {
      categoryId: 'cat-food',
      categoryName: 'Thực phẩm chế biến',
      gmvMinor: 50_000_000,
      gmvShareBps: 4000,
      quantitySold: 200,
      orderCount: 40,
    },
  ],
  ocopStarBreakdown: [
    { starRating: 5, gmvMinor: 75_000_000, gmvShareBps: 6000, quantitySold: 300 },
    { starRating: 4, gmvMinor: 50_000_000, gmvShareBps: 4000, quantitySold: 200 },
  ],
  regionalBreakdown: [
    {
      provinceId: 'prov-tn',
      provinceCode: 'TN',
      provinceName: 'Thái Nguyên',
      regionName: 'Đông Bắc Bộ',
      gmvMinor: 75_000_000,
      gmvShareBps: 6000,
      vendorCount: 12,
      quantitySold: 300,
    },
  ],
  paymentMix: [
    {
      method: 'VIETQR',
      subOrderCount: 70,
      orderShareBps: 7000,
      gmvMinor: 90_000_000,
      gmvShareBps: 7200,
      cancelledCount: 1,
      cancellationRateBps: 143,
    },
    {
      method: 'COD',
      subOrderCount: 30,
      orderShareBps: 3000,
      gmvMinor: 35_000_000,
      gmvShareBps: 2800,
      cancelledCount: 2,
      cancellationRateBps: 667,
    },
  ],
  conversionFunnel: {
    productViews: 4200,
    productClicks: 980,
    paidSubOrders: 100,
    completedSubOrders: 92,
  },
  topProducts: [
    {
      productId: 'prod-top-1',
      productName: 'Trà Đinh Tiến Vua',
      vendorId: 'ven-1',
      vendorName: 'HTX Trà Tân Cương',
      provinceName: 'Thái Nguyên',
      ocopStarRating: 5,
      quantitySold: 180,
      gmvMinor: 54_000_000,
      gmvShareBps: 4320,
    },
  ],
  topVendors: [
    {
      vendorId: 'ven-1',
      vendorName: 'HTX Trà Tân Cương',
      provinceName: 'Thái Nguyên',
      completedOrderCount: 55,
      gmvMinor: 75_000_000,
      commissionMinor: 6_000_000,
      gmvShareBps: 6000,
    },
  ],
  reviewsPulse: {
    totalReviews: 240,
    averageRatingBps: 488,
    mediaReviews: 144,
    mediaRateBps: 6000,
    distribution: [
      { stars: 5, count: 210, shareBps: 8750 },
      { stars: 4, count: 22, shareBps: 917 },
      { stars: 3, count: 5, shareBps: 208 },
      { stars: 2, count: 2, shareBps: 83 },
      { stars: 1, count: 1, shareBps: 42 },
    ],
    topRatedProducts: [
      {
        productId: 'prod-top-1',
        productName: 'Trà Đinh Tiến Vua',
        vendorName: 'HTX Trà Tân Cương',
        reviewCount: 85,
        averageRatingBps: 495,
      },
    ],
    lowRatedAlerts: [],
  },
  lossBreakdown: {
    byCancelInitiator: [{ initiator: 'BUYER', count: 2, shareBps: 6667 }],
    byDisputeReason: [
      { reasonCode: 'DAMAGED', count: 1, claimedAmountMinor: 350_000, shareBps: 10000 },
    ],
  },
};

interface MockOptions {
  summaryFails?: boolean;
  seriesHangs?: boolean;
  emptySeries?: boolean;
  queuesFail?: boolean;
  noQueues?: boolean;
}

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

function page(total: number) {
  return { data: [], meta: { page: 1, limit: 1, total, totalPages: total } };
}

function mockApi(options: MockOptions = {}) {
  const range = resolveDashboardPeriod('this-month', new Date());
  const firstDay = daysOf(range)[0] ?? '';

  const fetchMock = vi.fn(async (url: string) => {
    const query = new URL(url, 'http://localhost').searchParams;

    if (url.includes('/admin/dashboard/summary')) {
      if (options.summaryFails === true) return problemJson(500);
      return json({
        data: {
          currencyCode: 'VND',
          period: { from: query.get('from'), to: query.get('to') },
          previousPeriod: { from: query.get('from'), to: query.get('to') },
          current: TOTALS,
          previous: PREVIOUS,
        },
      });
    }

    if (url.includes('/admin/dashboard/revenue-series')) {
      if (options.seriesHangs === true) return new Promise<Response>(() => undefined);
      return json({
        data: {
          currencyCode: 'VND',
          period: { from: query.get('from'), to: query.get('to') },
          granularity: 'day',
          timeZone: 'Asia/Ho_Chi_Minh',
          points:
            options.emptySeries === true
              ? []
              : [
                  {
                    bucket: `${firstDay}T00:00:00+07:00`,
                    gmvMinor: 5_000_000,
                    subOrderCount: 12,
                    deliveredSubOrderCount: 9,
                    cancelledSubOrderCount: 2,
                  },
                ],
        },
      });
    }

    if (url.includes('/admin/dashboard/analytics')) {
      if (options.seriesHangs === true) return new Promise<Response>(() => undefined);
      return json({
        data:
          options.emptySeries === true
            ? {
                ...ANALYTICS,
                categoryBreakdown: [],
                ocopStarBreakdown: [],
                regionalBreakdown: [],
                paymentMix: [],
                topProducts: [],
                topVendors: [],
                conversionFunnel: {
                  productViews: 0,
                  productClicks: 0,
                  paidSubOrders: 0,
                  completedSubOrders: 0,
                },
              }
            : ANALYTICS,
      });
    }

    if (options.queuesFail === true) return problemJson(500);
    const none = options.noQueues === true;

    if (url.includes('/admin/products')) {
      return json(page(query.get('status') === 'PUBLISHED' ? 4520 : none ? 0 : 15));
    }
    if (url.includes('/admin/vendor-operations/stats')) {
      return json({
        data: {
          windowDays: 30,
          window: { from: '2026-10-01T00:00:00Z', to: '2026-10-31T00:00:00Z' },
          thresholds: { minSampleSize: 10, warningFromBps: 500, violationAboveBps: 1000 },
          total: 50,
          counts: { NORMAL: 40, WARNING: 3, VIOLATION: none ? 0 : 5, INSUFFICIENT_DATA: 2 },
        },
      });
    }
    if (url.includes('/admin/vendor-applications/stats')) {
      return json({
        data: { awaitingReview: none ? 0 : 4, overdue: none ? 0 : 1, decidedToday: 2 },
      });
    }
    if (url.includes('/admin/vendor-certifications')) {
      return json(page(none ? 0 : 2));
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

function renderPage(route = '/admin') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <AdminDashboardPage />
          <LocationProbe />
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function calledUrls(fetchMock: ReturnType<typeof vi.fn>, fragment: string): URL[] {
  return fetchMock.mock.calls
    .map(([url]) => String(url))
    .filter((url) => url.includes(fragment))
    .map((url) => new URL(url, 'http://localhost'));
}

describe('resolveDashboardPeriod', () => {
  // 2026-11-01T01:00+07:00 is still 31 October in UTC.
  const now = new Date('2026-10-31T18:00:00.000Z');

  it('starts this month at Vietnam midnight, not UTC midnight', () => {
    expect(resolveDashboardPeriod('this-month', now)).toEqual({
      from: '2026-10-31T17:00:00.000Z',
      to: '2026-11-01T17:00:00.000Z',
    });
  });

  it('closes last month where this month opens', () => {
    expect(resolveDashboardPeriod('last-month', now)).toEqual({
      from: '2026-09-30T17:00:00.000Z',
      to: '2026-10-31T17:00:00.000Z',
    });
  });

  it('counts thirty whole days, today included', () => {
    const range = resolveDashboardPeriod('last-30-days', now);
    expect(range.to).toBe('2026-11-01T17:00:00.000Z');
    expect(daysOf(range)).toHaveLength(30);
    expect(daysOf(range).at(-1)).toBe('2026-11-01');
  });
});

describe('AdminDashboardPage', () => {
  beforeEach(async () => {
    resetHttpClientForTests();
    await i18n.changeLanguage('vi');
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

  it('renders the four tiles with GMV in place of traffic, chips coloured by meaning', async () => {
    mockApi();
    renderPage();

    expect(await screen.findByText('Tổng HTX hoạt động')).toBeInTheDocument();
    expect(screen.getByText('Sản phẩm OCOP')).toBeInTheDocument();
    expect(screen.getByText('Tổng giá trị giao dịch (GMV)')).toBeInTheDocument();
    expect(screen.queryByText(/Lượng truy cập/)).not.toBeInTheDocument();

    expect(await screen.findByText('45')).toBeInTheDocument();
    // 300 bps against 350: the rate fell, which is good news.
    const rateChip = await screen.findByText(/-0,5\s?%/);
    expect(rateChip.className).toContain('success');
    // 40 → 45 active shops.
    expect(screen.getByText(/\+12,5\s?%/).className).toContain('success');
    // The product tile's chip is the review queue, not a growth figure.
    expect(await screen.findByText(/4\.520/)).toBeInTheDocument();
    expect(screen.getByText('SP chờ duyệt')).toBeInTheDocument();
  });

  it('renders enterprise category & payment donuts, top 5 leaderboards, regional ranking, and conversion funnel', async () => {
    mockApi();
    renderPage();

    expect(
      await screen.findByRole('figure', {
        name: 'Biểu đồ tỷ trọng GMV theo ngành hàng và hạng sao OCOP toàn sàn',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('figure', {
        name: 'Biểu đồ cơ cấu phương thức thanh toán toàn sàn',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('figure', {
        name: 'Bảng xếp hạng Top 5 sản phẩm và hợp tác xã dẫn đầu GMV',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('figure', {
        name: 'Phễu chuyển đổi mua sắm toàn sàn',
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Trà Đinh Tiến Vua').length).toBeGreaterThan(0);
    expect(screen.getByText('Doanh thu hoa hồng sàn')).toBeInTheDocument();
  });

  it('sends this month as from/to in Vietnam time and switches period through the URL', async () => {
    const { fetchMock } = mockApi();
    renderPage();

    await screen.findByText('45');
    const expected = resolveDashboardPeriod('this-month', new Date());
    const first = calledUrls(fetchMock, '/admin/dashboard/summary')[0];
    expect(first?.searchParams.get('from')).toBe(expected.from);
    expect(first?.searchParams.get('to')).toBe(expected.to);

    fireEvent.change(screen.getByLabelText('Kỳ báo cáo'), { target: { value: 'last-month' } });

    expect(screen.getByTestId('search')).toHaveTextContent('?period=last-month');
    const lastMonth = resolveDashboardPeriod('last-month', new Date());
    await waitFor(() => {
      const calls = calledUrls(fetchMock, '/admin/dashboard/summary');
      expect(calls.at(-1)?.searchParams.get('from')).toBe(lastMonth.from);
    });
    expect(
      calledUrls(fetchMock, '/admin/dashboard/revenue-series').at(-1)?.searchParams.get('to'),
    ).toBe(lastMonth.to);
  });

  it('charts delivered and cancelled counts per day', async () => {
    mockApi();
    renderPage();

    const chart = await screen.findByRole('figure', {
      name: 'Số đơn giao hàng thành công và bị huỷ theo ngày',
    });
    const table = within(chart).getByRole('table');
    await waitFor(() => {
      expect(within(table).getByText('9')).toBeInTheDocument();
    });
    expect(within(table).getByText('2')).toBeInTheDocument();
    expect(within(table).getByText('Giao hàng thành công')).toBeInTheDocument();
    expect(within(table).getByText('Đơn hàng bị huỷ')).toBeInTheDocument();
    // Q33: the chart's cancellations are a statistic, not the cooperative penalty.
    expect(
      screen.getByText(/đếm mọi đơn huỷ sau thanh toán, kể cả do khách huỷ/),
    ).toBeInTheDocument();
  });

  it('shows a skeleton while the chart loads and a message when the period is empty', async () => {
    mockApi({ seriesHangs: true });
    const { unmount } = renderPage();
    await screen.findByText('45');
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
    unmount();

    mockApi({ emptySeries: true });
    renderPage();
    expect(await screen.findByText('Chưa có đơn hàng nào trong kỳ này.')).toBeInTheDocument();
  });

  it('reads each queue from its owner endpoint and links to the work', async () => {
    const { fetchMock } = mockApi();
    renderPage();

    const products = await screen.findByText('15 sản phẩm đang chờ duyệt');
    expect(screen.getByText('5 HTX vi phạm tỷ lệ huỷ đơn')).toBeInTheDocument();
    expect(screen.getByText(/Vượt mức 10\s?%/)).toBeInTheDocument();
    expect(screen.getByText('4 hồ sơ đăng ký gian hàng chờ thẩm định')).toBeInTheDocument();
    expect(screen.getByText('1 hồ sơ đã quá hạn thẩm định')).toBeInTheDocument();
    expect(screen.getByText('2 chứng nhận cơ sở chờ xác minh')).toBeInTheDocument();
    expect(products).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'Xử lý ngay' })).toHaveAttribute(
      'href',
      '/admin/products?tab=pending',
    );
    expect(screen.getByRole('link', { name: 'Kiểm tra ngay' })).toHaveAttribute(
      'href',
      '/admin/operations?level=VIOLATION',
    );

    const productCalls = calledUrls(fetchMock, '/admin/products');
    expect(
      productCalls.some(
        (url) =>
          url.searchParams.get('status') === 'PENDING_REVIEW' &&
          url.searchParams.get('limit') === '1',
      ),
    ).toBe(true);
    const certCall = calledUrls(fetchMock, '/admin/vendor-certifications')[0];
    expect(certCall?.searchParams.get('status')).toBe('PENDING');
    expect(certCall?.searchParams.get('limit')).toBe('1');
    expect(calledUrls(fetchMock, '/admin/vendor-applications/stats')).not.toHaveLength(0);
  });

  it('says so when nothing is waiting', async () => {
    mockApi({ noQueues: true });
    renderPage();
    expect(await screen.findByText('Không có việc nào đang chờ xử lý.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Xử lý ngay' })).not.toBeInTheDocument();
  });

  it('reports errors instead of zeros', async () => {
    mockApi({ summaryFails: true, queuesFail: true });
    renderPage();

    expect(
      await screen.findByText('Không tải được số liệu tổng quan. Tải lại trang để thử lại.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Không tải được danh sách việc cần xử lý')).toBeInTheDocument();
    expect(screen.queryByText('Không có việc nào đang chờ xử lý.')).not.toBeInTheDocument();
  });
});
