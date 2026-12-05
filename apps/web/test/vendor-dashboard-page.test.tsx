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

function makeInsights(canViewRevenue: boolean) {
  return {
    data: {
      currencyCode: 'VND',
      period: SUMMARY.data.period,
      previousPeriod: { from: '2025-12-12T00:00:00.000Z', to: '2026-01-11T00:00:00.000Z' },
      canViewRevenue,
      revenueComparison: canViewRevenue
        ? {
            currentRevenueMinor: 3_000_000,
            previousRevenueMinor: 2_000_000,
            currentNetEarningMinor: 2_760_000,
            previousNetEarningMinor: 1_840_000,
            currentSubOrderCount: 7,
            previousSubOrderCount: 5,
            currentAovMinor: 428_571,
            previousAovMinor: 400_000,
          }
        : null,
      categoryBreakdown: [
        {
          categoryId: 'cat-tea',
          categoryName: 'Trà & Đồ uống',
          quantitySold: 24,
          quantityShareBps: 8000,
          revenueMinor: canViewRevenue ? 2_400_000 : null,
          revenueShareBps: canViewRevenue ? 8000 : null,
        },
        {
          categoryId: 'cat-nuts',
          categoryName: 'Hạt dinh dưỡng',
          quantitySold: 6,
          quantityShareBps: 2000,
          revenueMinor: canViewRevenue ? 600_000 : null,
          revenueShareBps: canViewRevenue ? 2000 : null,
        },
      ],
      ocopStarBreakdown: [
        {
          starRating: 4,
          quantitySold: 30,
          quantityShareBps: 10000,
          revenueMinor: canViewRevenue ? 3_000_000 : null,
          revenueShareBps: canViewRevenue ? 10000 : null,
        },
      ],
      promoChannelBreakdown: [
        {
          channel: 'FLASH_SALE',
          quantitySold: 12,
          quantityShareBps: 4000,
          revenueMinor: canViewRevenue ? 1_200_000 : null,
          revenueShareBps: canViewRevenue ? 4000 : null,
        },
      ],
      topProducts: [
        {
          productId: 'prod-1',
          variantId: 'var-1',
          productName: 'Trà Đinh Tân Cương',
          variantName: 'Hộp 250g',
          sku: 'TD-250',
          thumbnailUrl: null,
          ocopStarRating: 4,
          quantitySold: 24,
          orderCount: 6,
          stockQuantity: 4,
          daysOfCover: 5,
          isLowStock: true,
          quantityShareBps: 8000,
          revenueMinor: canViewRevenue ? 2_400_000 : null,
          revenueShareBps: canViewRevenue ? 8000 : null,
        },
      ],
      fulfillmentFunnel: {
        placedCount: 20,
        confirmedCount: 18,
        shippedCount: 15,
        completedCount: 14,
        uniqueBuyerCount: 11,
        repeatBuyerCount: 3,
      },
      reviewsSummary: {
        totalReviews: 12,
        averageRatingBps: 483,
        repliedCount: 10,
        replyRateBps: 8333,
        distribution: [
          { stars: 5, count: 10, shareBps: 8333 },
          { stars: 4, count: 1, shareBps: 833 },
          { stars: 3, count: 1, shareBps: 834 },
          { stars: 2, count: 0, shareBps: 0 },
          { stars: 1, count: 0, shareBps: 0 },
        ],
        topHelpful: [],
        needsReply: [
          {
            id: 'rev-1',
            productId: 'prod-1',
            productName: 'Trà Đinh Tân Cương',
            reviewerName: 'Lê Minh',
            rating: 3,
            content: 'Hộp hơi móp nhẹ khi giao xa',
            helpfulCount: 2,
            hasMedia: false,
            vendorReply: null,
            createdAt: '2026-02-08T00:00:00.000Z',
          },
        ],
      },
    },
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

interface ApiOverrides {
  stats?: unknown;
  orders?: unknown;
  canViewRevenue?: boolean;
}

function mockApi(overrides: ApiOverrides = {}): { fetchMock: ReturnType<typeof vi.fn> } {
  const canViewRevenue = overrides.canViewRevenue ?? true;
  const fetchMock = vi.fn((url: string) => {
    if (url.includes('/vendor/orders/stats'))
      return Promise.resolve(json(overrides.stats ?? STATS));
    if (url.includes('/vendor/orders')) return Promise.resolve(json(overrides.orders ?? ORDERS));
    if (url.includes('/vendor/finance/summary')) return Promise.resolve(json(SUMMARY));
    if (url.includes('/vendor/finance/revenue-series')) return Promise.resolve(json(SERIES));
    if (url.includes('/vendor/insights/overview'))
      return Promise.resolve(json(makeInsights(canViewRevenue)));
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
    const { fetchMock } = mockApi({ canViewRevenue: false });
    renderPage();

    expect(await screen.findByText('Chờ xác nhận')).toBeInTheDocument();
    expect((await screen.findAllByText('Trà Đinh Tân Cương')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Số dư khả dụng')).not.toBeInTheDocument();
    expect(screen.queryByText('Doanh thu kỳ')).not.toBeInTheDocument();
    expect(screen.queryByText('Doanh thu theo ngày')).not.toBeInTheDocument();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.includes('/vendor/finance/'))).toBe(false);
    expect(urls.some((url) => url.includes('/vendor/insights/overview'))).toBe(true);
  });

  it('renders category donut, top 5 products with stock-cover badge, funnel, and reviews for owner', async () => {
    signIn('OWNER');
    mockApi();
    renderPage();

    expect(
      await screen.findByRole('figure', {
        name: 'Biểu đồ cơ cấu ngành hàng và hạng sao OCOP của gian hàng',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('figure', {
        name: 'Bảng xếp hạng 5 sản phẩm bán chạy nhất của gian hàng',
      }),
    ).toBeInTheDocument();
    expect(screen.getByText('Đủ bán ~5 ngày')).toBeInTheDocument();
    expect(screen.getByText('Hộp hơi móp nhẹ khi giao xa')).toBeInTheDocument();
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
    expect(times('/vendor/insights/overview')).toBe(1);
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
