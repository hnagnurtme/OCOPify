import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { FinanceOverviewPage } from '@/features/finance';
import { remainingHold } from '@/features/finance/format';
import { resolveFinancePeriod } from '@/features/finance/period';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import i18n from '@/lib/i18n';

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
}

function mockApi(options: MockOptions = {}) {
  const fetchMock = vi.fn(async (url: string) => {
    await Promise.resolve();
    const query = new URL(url, 'http://localhost').searchParams;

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
          {page}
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
