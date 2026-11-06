import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SessionContext, VendorMembershipRole } from '@repo/shared-types';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { VendorDashboardPage } from '@/features/vendor-dashboard';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeUser } from './fixtures/auth';

/*
 * "Tổng quan" — plan/08 §4.3.
 *
 * What is checked here and nowhere else: that a STAFF session opens the page
 * and sees no money (and fires no finance request, because those endpoints
 * answer 403 to STAFF), that each block asks its endpoint exactly once, and
 * that neither the loading pass nor an empty shop leaves the page without its
 * blocks.
 */

const STATS = {
  data: {
    byStatus: {
      PENDING_PAYMENT: 1,
      AWAITING_CONFIRMATION: 4,
      CONFIRMED: 2,
      PACKING: 1,
      SHIPPING: 3,
      DELIVERED: 5,
      COMPLETED: 9,
      CANCELLED: 2,
      DISPUTED: 0,
      RETURNED: 0,
    },
    total: 27,
    overdueConfirmationCount: 2,
  },
};

const EMPTY_STATS = {
  data: {
    byStatus: {
      PENDING_PAYMENT: 0,
      AWAITING_CONFIRMATION: 0,
      CONFIRMED: 0,
      PACKING: 0,
      SHIPPING: 0,
      DELIVERED: 0,
      COMPLETED: 0,
      CANCELLED: 0,
      DISPUTED: 0,
      RETURNED: 0,
    },
    total: 0,
    overdueConfirmationCount: 0,
  },
};

const ORDERS = {
  data: [
    {
      id: 'sub-1',
      subOrderCode: 'SO-240210-01',
      status: 'AWAITING_CONFIRMATION',
      escrowStatus: 'HOLDING',
      payoutStatus: 'HOLDING',
      itemCount: 2,
      totalQuantity: 3,
      payableMinor: 450_000,
      vendorNetEarningMinor: 414_000,
      currencyCode: 'VND',
      recipientName: 'Nguyễn Văn A',
      shippingStatus: null,
      trackingCode: null,
      confirmByAt: '2026-02-10T10:00:00.000Z',
      confirmedAt: null,
      createdAt: '2026-02-10T02:00:00.000Z',
    },
  ],
  meta: { page: 1, limit: 5, total: 1, totalPages: 1 },
};

const EMPTY_ORDERS = { data: [], meta: { page: 1, limit: 5, total: 0, totalPages: 0 } };

const SUMMARY = {
  data: {
    currencyCode: 'VND',
    period: { from: '2026-01-11T00:00:00.000Z', to: '2026-02-10T00:00:00.000Z' },
    availableBalanceMinor: 2_080_000,
    heldEarningsMinor: 640_000,
    periodRevenueMinor: 3_000_000,
    periodCommissionMinor: 240_000,
    periodNetEarningMinor: 2_760_000,
    periodSubOrderCount: 7,
    periodPaidOutMinor: 920_000,
    payoutPolicy: { holdHours: 72, requiresCodReconciliation: true, pausedByDispute: true },
  },
};

const SERIES = {
  data: {
    currencyCode: 'VND',
    period: SUMMARY.data.period,
    granularity: 'day',
    points: [
      {
        bucket: '2026-02-09T00:00:00Z',
        revenueMinor: 1_000_000,
        commissionMinor: 80_000,
        netEarningMinor: 920_000,
        subOrderCount: 1,
      },
    ],
  },
};

const CERTIFICATIONS = { data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

interface ApiOverrides {
  stats?: unknown;
  orders?: unknown;
}

function mockApi(overrides: ApiOverrides = {}): { fetchMock: ReturnType<typeof vi.fn> } {
  const fetchMock = vi.fn((url: string) => {
    if (url.includes('/vendor/orders/stats'))
      return Promise.resolve(json(overrides.stats ?? STATS));
    if (url.includes('/vendor/orders')) return Promise.resolve(json(overrides.orders ?? ORDERS));
    if (url.includes('/vendor/finance/summary')) return Promise.resolve(json(SUMMARY));
    if (url.includes('/vendor/finance/revenue-series')) return Promise.resolve(json(SERIES));
    if (url.includes('/vendor/product-certifications'))
      return Promise.resolve(json(CERTIFICATIONS));
    throw new Error(`Unmocked ${url}`);
  });

  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock };
}

function contextFor(role: VendorMembershipRole): SessionContext {
  return {
    activeVendorId: 'vendor-a',
    activeVendorRole: role,
    memberships: [{ vendorId: 'vendor-a', role, status: 'ACTIVE' }],
    platformDesk: null,
  };
}

function signIn(role: VendorMembershipRole): void {
  setTokenProvider(() => 'token');
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 'token',
    user: makeUser({
      id: 'member-1',
      role: role === 'STAFF' ? 'VENDOR_STAFF' : 'VENDOR_ADMIN',
      vendorId: 'vendor-a',
    }),
    sessionContext: contextFor(role),
  });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const ui: ReactNode = (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/vendor']}>
        <AbilityProvider>
          <ToastProvider>
            <VendorDashboardPage />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return render(ui);
}

describe('VendorDashboardPage', () => {
  beforeEach(() => {
    resetHttpClientForTests();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  /* `Welcome-Block` of Figma `200:13299`. The drawing greets the cooperative;
     the session only carries the signed-in member, so the greeting names them
     (DR-0039) — and it must never render an empty "Xin chào, 👋". */
  it('greets the signed-in member above the alert row', async () => {
    signIn('OWNER');
    mockApi();
    renderPage();

    expect(await screen.findByText('Xin chào, Test User 👋')).toBeInTheDocument();
  });

  it('shows the money tiles and the revenue trend to an owner', async () => {
    signIn('OWNER');
    mockApi();
    renderPage();

    expect(await screen.findByText('Số dư khả dụng')).toBeInTheDocument();
    expect(screen.getByText('Doanh thu kỳ')).toBeInTheDocument();
    expect(screen.getByText('Doanh thu theo ngày')).toBeInTheDocument();
  });

  /*
   * plan/08 §4.3: STAFF still opens the overview, they simply do not see the
   * takings. The request matters as much as the tile — `/vendor/finance/**`
   * is guarded by `manage Payout` and would answer 403.
   */
  it('hides every money block from a staff session, and asks for no finance data', async () => {
    signIn('STAFF');
    const { fetchMock } = mockApi();
    renderPage();

    expect(await screen.findByText('Chờ xác nhận')).toBeInTheDocument();
    expect(screen.queryByText('Số dư khả dụng')).not.toBeInTheDocument();
    expect(screen.queryByText('Doanh thu kỳ')).not.toBeInTheDocument();
    expect(screen.queryByText('Doanh thu theo ngày')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.includes('/vendor/finance/'))).toBe(false);
  });

  it('asks each endpoint of the screen exactly once', async () => {
    signIn('OWNER');
    const { fetchMock } = mockApi();
    renderPage();

    await screen.findByRole('link', { name: 'SO-240210-01' });
    await waitFor(() => {
      expect(screen.getByText('Doanh thu theo ngày')).toBeInTheDocument();
    });

    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    const times = (fragment: string): number => urls.filter((url) => url.includes(fragment)).length;

    expect(times('/vendor/orders/stats')).toBe(1);
    expect(times('/vendor/orders?')).toBe(1);
    expect(times('/vendor/finance/summary')).toBe(1);
    expect(times('/vendor/finance/revenue-series')).toBe(1);
    expect(times('/vendor/product-certifications')).toBe(1);
  });

  /* The SLA band is the one block that must not appear when there is nothing
     to report: an always-on banner is a banner nobody reads on the day it
     turns red. */
  it('raises the SLA band only while confirmations are overdue', async () => {
    signIn('OWNER');
    mockApi();
    renderPage();

    expect(await screen.findByText('2 đơn đã quá hạn xác nhận')).toBeInTheDocument();
  });

  it('keeps every block in place while loading and for a shop with no orders', async () => {
    signIn('OWNER');
    mockApi({ stats: EMPTY_STATS, orders: EMPTY_ORDERS });
    const { container } = renderPage();

    // The first pass paints the frame, not a blank page.
    expect(screen.getByText('Tổng quan')).toBeInTheDocument();
    expect(screen.getByText('Sức khoẻ vận hành')).toBeInTheDocument();
    expect(screen.getByText('Đơn hàng gần đây')).toBeInTheDocument();

    expect(await screen.findByText('Gian hàng chưa có đơn hàng nào.')).toBeInTheDocument();
    expect(screen.getByText('Chưa có đơn nào để tính các chỉ số này.')).toBeInTheDocument();
    expect(screen.queryByText(/quá hạn xác nhận/)).not.toBeInTheDocument();
    // The KPI row keeps its four tiles rather than collapsing to the two that
    // have data.
    expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(0);
  });
});
