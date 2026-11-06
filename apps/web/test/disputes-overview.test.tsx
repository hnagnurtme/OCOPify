import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DisputeOverviewPage } from '@/features/disputes';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import i18n from '@/lib/i18n';

/*
 * "Tổng quan" of the dispute desk (DR-0046 §6). Checked here: the three tiles
 * read their own fields, the day-over-day chip is coloured by meaning, the
 * small-claim row links to the case list and states the Q51 auto-refund, the
 * late pick-up row links to the RETRIEVING cases, and an error leaves no
 * endless skeleton.
 */

const SUMMARY = {
  currencyCode: 'VND',
  asOf: '2026-11-06T03:00:00.000Z',
  dayStartedAt: '2026-11-05T17:00:00.000Z',
  smallClaimThresholdMinor: 150_000,
  openCases: { current: 142, yesterday: 130 },
  frozenEscrow: { amountMinor: 85_400_000, subOrderCount: 120 },
  pendingRto: { current: 28, yesterday: 33 },
  smallClaimsOpen: 5,
  autoResolve: { pending: 3, nextAt: '2026-11-06T05:00:00.000Z' },
  overdueRetrievals: 2,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockApi(response: () => Response) {
  const fetchMock = vi.fn((url: string): Promise<Response> => {
    if (url.includes('/disputes/summary')) return Promise.resolve(response());
    throw new Error(`Unmocked ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/disputes']}>
        <DisputeOverviewPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('DisputeOverviewPage', () => {
  beforeEach(async () => {
    resetHttpClientForTests();
    await i18n.changeLanguage('vi');
    setTokenProvider(() => 'token');
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows the three tiles with their day-over-day chips', async () => {
    mockApi(() => json({ data: SUMMARY }));
    renderPage();

    expect(await screen.findByText('142')).toBeInTheDocument();
    expect(screen.getByText('Khiếu nại chờ xử lý')).toBeInTheDocument();
    expect(screen.getByText('Ký quỹ đang đóng băng')).toBeInTheDocument();
    expect(screen.getByText('Đơn RTO chờ thẩm định')).toBeInTheDocument();
    expect(screen.getByText('28')).toBeInTheDocument();
    expect(screen.getByText('+12 ca')).toBeInTheDocument();
    expect(screen.getByText('-5 ca')).toBeInTheDocument();
    expect(screen.getByText('Thuộc 120 đơn con bị đóng băng')).toBeInTheDocument();
  });

  it('links the small-claim row and states when the system refunds on its own', async () => {
    mockApi(() => json({ data: SUMMARY }));
    renderPage();

    expect(await screen.findByText('5 ca chờ duyệt hoàn tiền ≤ 150.000đ')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Phân xử' })).toHaveAttribute(
      'href',
      '/disputes/cases',
    );
    expect(screen.getByText(/tự động hoàn tiền cho 3 ca/)).toBeInTheDocument();
  });

  it('links the late pick-up row to the cases being retrieved', async () => {
    mockApi(() => json({ data: SUMMARY }));
    renderPage();

    expect(await screen.findByText('2 ca bưu tá chậm đi thu hồi hàng')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kiểm tra' })).toHaveAttribute(
      'href',
      '/disputes/cases?status=RETRIEVING',
    );
  });

  it('says so when nothing is close to its deadline', async () => {
    mockApi(() =>
      json({
        data: {
          ...SUMMARY,
          smallClaimsOpen: 0,
          overdueRetrievals: 0,
          autoResolve: { pending: 0, nextAt: null },
        },
      }),
    );
    renderPage();

    expect(await screen.findByText('Không có ca nào sắp chạm hạn.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Phân xử' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Kiểm tra' })).not.toBeInTheDocument();
  });

  it('shows an error with a retry and drops the queue card', async () => {
    mockApi(
      () =>
        new Response(JSON.stringify({ status: 500, title: 'Error', code: 'ERROR', traceId: 't' }), {
          status: 500,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
    );
    renderPage();

    expect(await screen.findByText('Không tải được số liệu tổng quan.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    expect(screen.queryByText('Cần xử lý')).not.toBeInTheDocument();
  });
});
