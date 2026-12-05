import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { AdminDashboardAnalyticsRepository } from '@/modules/admin-insights/admin-dashboard-analytics.repository.js';
import {
  DISCIPLINE_THRESHOLDS,
  MAX_PERIOD_DAYS,
  MS_PER_DAY,
} from '@/modules/admin-insights/admin-insights.constants.js';
import {
  deriveDisciplineLevel,
  toCancellationRateBps,
} from '@/modules/admin-insights/admin-insights.mapper.js';
import {
  AdminInsightsRepository,
  type CertificationDbRow,
  type CertificationFilter,
  type PageQuery,
  type Period,
  type SummaryTotalsRow,
  type VendorOperationDbRow,
  type VendorOperationQuery,
} from '@/modules/admin-insights/admin-insights.repository.js';
import {
  AdminInsightsService,
  previousPeriodOf,
  resolvePeriod,
} from '@/modules/admin-insights/admin-insights.service.js';

interface VendorPage {
  rows: VendorOperationDbRow[];
  total: number;
}
interface CertPage {
  rows: CertificationDbRow[];
  total: number;
}

/**
 * No database here: the repository is a mock, so these tests prove the rules
 * the service and mapper own (windows, rates, levels, paging). The SQL itself
 * — GMV predicate, the SQL paging, the RLS-mirroring `hiddenProductCount` — is
 * covered by `admin-insights.integration.spec.ts`, which needs the migrated
 * test database (`just test-integration`).
 */
const ADMIN: AuthContext = {
  id: '7b7b0a5e-9f6e-4f10-9a1a-1f1a1c0d2e33',
  jti: 'jti-1',
  email: 'admin@example.test',
  role: 'PLATFORM_ADMIN',
};

function totals(overrides: Partial<SummaryTotalsRow> = {}): SummaryTotalsRow {
  return {
    gmvMinor: 0,
    paidSubOrderCount: 0,
    cancelledSubOrderCount: 0,
    refundedSubOrderCount: 0,
    activeVendorCount: 0,
    ...overrides,
  };
}

function vendorRow(
  id: string,
  total: number,
  cancelled: number,
  overrides: Partial<VendorOperationDbRow> = {},
): VendorOperationDbRow {
  return {
    vendorId: id,
    vendorName: `HTX ${id}`,
    operationalStatus: 'READY_FOR_SALE',
    isActive: true,
    totalSubOrders: total,
    cancelledSubOrders: cancelled,
    activeSuspension: null,
    ...overrides,
  };
}

function certRow(id: string, expiresAt: string, overrides: Partial<CertificationDbRow> = {}) {
  return {
    id,
    kind: 'PRODUCT_OCOP',
    certificateNumber: `CN-${id}`,
    issuingAuthority: 'UBND tỉnh',
    expiresAt: new Date(expiresAt),
    vendorId: 'v1',
    vendorName: 'HTX Một',
    product: { id: `p-${id}`, name: `SP ${id}`, starRating: 4 },
    hiddenProductCount: 0,
    ...overrides,
  } satisfies CertificationDbRow;
}

async function harness() {
  const repo = {
    findSummaryTotals: vi.fn<(period: Period, tx: unknown) => Promise<SummaryTotalsRow>>(),
    findRevenueSeries: vi.fn().mockResolvedValue([]),
    findVendorOperationRows: vi.fn<() => Promise<VendorOperationDbRow[]>>().mockResolvedValue([]),
    findVendorOperationPage: vi
      .fn<(window: Period, query: VendorOperationQuery, tx: unknown) => Promise<VendorPage>>()
      .mockResolvedValue({ rows: [], total: 0 }),
    findCertificationPage: vi
      .fn<
        (
          filter: CertificationFilter,
          kinds: readonly string[],
          page: PageQuery,
          tx: unknown,
        ) => Promise<CertPage>
      >()
      .mockResolvedValue({ rows: [], total: 0 }),
    findCertificationStats: vi.fn(),
  };
  const analyticsRepo = {
    findPeriodFinancials: vi
      .fn()
      .mockResolvedValueOnce({
        gmvMinor: 10_000_000,
        commissionMinor: 800_000,
        revenueOrderCount: 20,
      })
      .mockResolvedValueOnce({
        gmvMinor: 8_000_000,
        commissionMinor: 640_000,
        revenueOrderCount: 16,
      }),
    findEscrowLiability: vi
      .fn()
      .mockResolvedValue({ holdingMinor: 3_500_000, frozenMinor: 400_000 }),
    findCategoryBreakdown: vi.fn().mockResolvedValue([
      {
        categoryId: 'c1',
        categoryName: 'Trà & Đồ uống',
        gmvMinor: 6_000_000,
        quantitySold: 40,
        orderCount: 12,
      },
      {
        categoryId: 'c2',
        categoryName: 'Đặc sản khô',
        gmvMinor: 4_000_000,
        quantitySold: 25,
        orderCount: 8,
      },
    ]),
    findOcopStarBreakdown: vi.fn().mockResolvedValue([
      { starRating: 4, gmvMinor: 7_000_000, quantitySold: 45 },
      { starRating: 3, gmvMinor: 3_000_000, quantitySold: 20 },
    ]),
    findRegionalBreakdown: vi.fn().mockResolvedValue([
      {
        provinceId: 'prov-1',
        provinceCode: 'TN',
        provinceName: 'Thái Nguyên',
        regionName: 'Đông Bắc Bộ',
        gmvMinor: 6_000_000,
        vendorCount: 4,
        quantitySold: 40,
      },
    ]),
    findPaymentMix: vi.fn().mockResolvedValue([
      { method: 'VIETQR', subOrderCount: 14, gmvMinor: 7_000_000, cancelledCount: 1 },
      { method: 'COD', subOrderCount: 8, gmvMinor: 3_000_000, cancelledCount: 2 },
    ]),
    findConversionFunnel: vi.fn().mockResolvedValue({
      productViews: 1000,
      productClicks: 250,
      paidSubOrders: 22,
      completedSubOrders: 19,
    }),
    findTopProducts: vi.fn().mockResolvedValue([
      {
        productId: 'p1',
        productName: 'Trà Đinh Hảo Hạng',
        vendorId: 'v1',
        vendorName: 'HTX Tân Cương',
        provinceName: 'Thái Nguyên',
        ocopStarRating: 5,
        quantitySold: 30,
        gmvMinor: 6_000_000,
      },
    ]),
    findTopVendors: vi.fn().mockResolvedValue([
      {
        vendorId: 'v1',
        vendorName: 'HTX Tân Cương',
        provinceName: 'Thái Nguyên',
        completedOrderCount: 12,
        gmvMinor: 6_000_000,
        commissionMinor: 480_000,
      },
    ]),
    findReviewPulse: vi.fn().mockResolvedValue({
      totalReviews: 20,
      ratingSum: 95,
      mediaReviews: 12,
      star1: 0,
      star2: 1,
      star3: 1,
      star4: 0,
      star5: 18,
    }),
    findTopBayesianRatedProducts: vi.fn().mockResolvedValue([]),
    findLowRatedProductAlerts: vi.fn().mockResolvedValue([]),
    findCancelInitiatorBreakdown: vi.fn().mockResolvedValue([
      { initiator: 'BUYER', count: 2 },
      { initiator: 'VENDOR', count: 1 },
    ]),
    findDisputeReasonBreakdown: vi
      .fn()
      .mockResolvedValue([{ reasonCode: 'DAMAGED', count: 1, claimedAmountMinor: 250_000 }]),
  };
  const runAsAdmin = vi
    .fn()
    .mockImplementation(async (_reason: string, fn: (tx: unknown) => Promise<unknown>) => fn({}));

  const moduleRef = await Test.createTestingModule({
    providers: [
      AdminInsightsService,
      { provide: AdminInsightsRepository, useValue: repo },
      { provide: AdminDashboardAnalyticsRepository, useValue: analyticsRepo },
      { provide: TransactionManager, useValue: { runAsAdmin } },
    ],
  }).compile();

  return { service: moduleRef.get(AdminInsightsService), repo, analyticsRepo, runAsAdmin };
}

describe('discipline rules (Spec §8.3)', () => {
  it('rounds the cancellation rate to basis points and survives zero orders', () => {
    expect(toCancellationRateBps(1, 8)).toBe(1250);
    expect(toCancellationRateBps(1, 3)).toBe(3333);
    expect(toCancellationRateBps(0, 0)).toBe(0);
  });

  it('is INSUFFICIENT_DATA with 9 paid sub-orders even when all are cancelled', () => {
    expect(deriveDisciplineLevel(9, toCancellationRateBps(9, 9))).toBe('INSUFFICIENT_DATA');
  });

  it('has a level from 10 paid sub-orders', () => {
    expect(deriveDisciplineLevel(10, toCancellationRateBps(0, 10))).toBe('NORMAL');
    expect(deriveDisciplineLevel(10, toCancellationRateBps(1, 10))).toBe('WARNING'); // 10%
    expect(deriveDisciplineLevel(10, toCancellationRateBps(2, 10))).toBe('VIOLATION');
  });

  it('places the 5% and 10% boundaries as the spec words them', () => {
    expect(deriveDisciplineLevel(20, 499)).toBe('NORMAL');
    expect(deriveDisciplineLevel(20, DISCIPLINE_THRESHOLDS.warningFromBps)).toBe('WARNING');
    expect(deriveDisciplineLevel(20, DISCIPLINE_THRESHOLDS.violationAboveBps)).toBe('WARNING');
    expect(deriveDisciplineLevel(20, 1001)).toBe('VIOLATION');
  });
});

describe('period resolution', () => {
  const now = new Date('2026-11-01T05:00:00.000Z');

  it('defaults to the thirty days ending now', () => {
    const period = resolvePeriod(undefined, undefined, now);

    expect(period.to).toEqual(now);
    expect(period.to.getTime() - period.from.getTime()).toBe(30 * MS_PER_DAY);
  });

  it('puts the previous period flush against the current one, same length', () => {
    const period = resolvePeriod('2026-10-01T00:00:00+07:00', '2026-11-01T00:00:00+07:00', now);
    const previous = previousPeriodOf(period);

    expect(previous.to).toEqual(period.from);
    expect(previous.to.getTime() - previous.from.getTime()).toBe(
      period.to.getTime() - period.from.getTime(),
    );
  });

  it('swaps a reversed pair and refuses a window beyond the cap', () => {
    const swapped = resolvePeriod('2026-10-10T00:00:00Z', '2026-10-01T00:00:00Z', now);
    expect(swapped.from.getTime()).toBeLessThan(swapped.to.getTime());

    expect(() => resolvePeriod('2020-01-01T00:00:00Z', '2026-01-01T00:00:00Z', now)).toThrow(
      String(MAX_PERIOD_DAYS),
    );
  });
});

describe('AdminInsightsService.getSummary', () => {
  it('derives the rate and carries the previous period beside the current one', async () => {
    const { service, repo, runAsAdmin } = await harness();
    // Hand-computed fixture: 3 paid-and-kept sub-orders of 1.000.000 + 2.500.000 + 750.000.
    const GMV = 1_000_000 + 2_500_000 + 750_000;
    repo.findSummaryTotals
      .mockResolvedValueOnce(
        totals({
          gmvMinor: GMV,
          paidSubOrderCount: 4,
          cancelledSubOrderCount: 1,
          refundedSubOrderCount: 1,
          activeVendorCount: 2,
        }),
      )
      .mockResolvedValueOnce(totals({ gmvMinor: 2_000_000, paidSubOrderCount: 2 }));

    const summary = await service.getSummary(
      { from: '2026-10-01T00:00:00+07:00', to: '2026-11-01T00:00:00+07:00' },
      ADMIN,
    );

    expect(summary.current.gmvMinor).toBe(4_250_000);
    expect(summary.current.cancellationRateBps).toBe(2500);
    expect(summary.previous.gmvMinor).toBe(2_000_000);
    expect(summary.previous.cancellationRateBps).toBe(0);
    expect(summary.previousPeriod.to).toBe(summary.period.from);
    expect(runAsAdmin.mock.calls[0]?.[0]).toBe(ADMIN.id);

    // The two reads are for adjoining windows, current first.
    const [currentWindow, previousWindow] = repo.findSummaryTotals.mock.calls.map(
      (call) => call[0],
    );
    expect(previousWindow?.to).toEqual(currentWindow?.from);
  });
});

describe('AdminInsightsService vendor operations', () => {
  it('levels 9 orders as INSUFFICIENT_DATA and 10 orders with a real level', async () => {
    const { service, repo } = await harness();
    repo.findVendorOperationPage.mockResolvedValue({
      rows: [vendorRow('ten', 10, 2), vendorRow('fine', 40, 1), vendorRow('nine', 9, 9)],
      total: 3,
    });

    const page = await service.listVendorOperations({ windowDays: 30, page: 1, limit: 20 }, ADMIN);
    const level = (id: string) => page.items.find((row) => row.vendorId === id)?.disciplineLevel;

    expect(level('nine')).toBe('INSUFFICIENT_DATA');
    expect(level('ten')).toBe('VIOLATION');
    expect(level('fine')).toBe('NORMAL');
    // Order is the repository's (SQL); the service keeps it.
    expect(page.items.map((row) => row.vendorId)).toEqual(['ten', 'fine', 'nine']);
    expect(page.items.every((row) => row.activeSuspension === null)).toBe(true);
    expect(page.meta.thresholds).toEqual(DISCIPLINE_THRESHOLDS);
    expect(page.meta.windowDays).toBe(30);
  });

  it('passes the open suspension through with ISO dates', async () => {
    const { service, repo } = await harness();
    const startsAt = new Date('2026-11-01T03:00:00.000Z');
    const minLiftedAt = new Date('2026-11-08T03:00:00.000Z');
    repo.findVendorOperationPage.mockResolvedValue({
      rows: [
        vendorRow('locked', 20, 5, { activeSuspension: { id: 's-1', startsAt, minLiftedAt } }),
      ],
      total: 1,
    });

    const page = await service.listVendorOperations({ windowDays: 30, page: 1, limit: 20 }, ADMIN);

    expect(page.items[0]?.activeSuspension).toEqual({
      id: 's-1',
      startsAt: '2026-11-01T03:00:00.000Z',
      minLiftedAt: '2026-11-08T03:00:00.000Z',
    });
  });

  it('hands the filter and the page to the repository and totals from its count', async () => {
    const { service, repo } = await harness();
    repo.findVendorOperationPage.mockResolvedValue({ rows: [vendorRow('a', 10, 2)], total: 2 });

    const page = await service.listVendorOperations(
      { windowDays: 30, level: 'VIOLATION', q: 'htx', page: 2, limit: 1 },
      ADMIN,
    );

    expect(repo.findVendorOperationPage.mock.calls[0]?.[1]).toEqual({
      q: 'htx',
      level: 'VIOLATION',
      page: 2,
      limit: 1,
    });
    expect(page.meta.total).toBe(2);
    expect(page.meta.totalPages).toBe(2);
    expect(page.items.map((row) => row.vendorId)).toEqual(['a']);
  });

  it('counts by level over every shop with the same formula as the table', async () => {
    const { service, repo } = await harness();
    repo.findVendorOperationRows.mockResolvedValue([
      vendorRow('a', 10, 2),
      vendorRow('b', 12, 1),
      vendorRow('c', 50, 1),
      vendorRow('d', 3, 3),
    ]);

    const stats = await service.getVendorOperationsStats({ windowDays: 30 }, ADMIN);

    expect(stats.total).toBe(4);
    expect(stats.counts).toEqual({
      NORMAL: 1,
      WARNING: 1,
      VIOLATION: 1,
      INSUFFICIENT_DATA: 1,
    });
    expect(stats.thresholds).toEqual(DISCIPLINE_THRESHOLDS);
  });
});

describe('AdminInsightsService certification expiries', () => {
  it('labels each row and totals from the repository count', async () => {
    const { service, repo } = await harness();
    const now = Date.now();
    const inDays = (days: number): string => new Date(now + days * MS_PER_DAY).toISOString();
    repo.findCertificationPage.mockResolvedValue({
      rows: [
        certRow('gone', inDays(-3), { hiddenProductCount: 1 }),
        certRow('soon', inDays(10), { kind: 'VENDOR_FACILITY', product: null }),
      ],
      total: 3,
    });

    const page = await service.listCertificationExpiries(
      { withinDays: 90, page: 1, limit: 2 },
      ADMIN,
    );

    expect(page.items.map((row) => row.id)).toEqual(['gone', 'soon']);
    expect(page.items[0]?.validityState).toBe('EXPIRED');
    expect(page.items[0]?.daysRemaining).toBeLessThanOrEqual(0);
    expect(page.items[0]?.hiddenProductCount).toBe(1);
    expect(page.items[1]?.validityState).toBe('EXPIRING_SOON');
    expect(page.items[1]?.product).toBeNull();
    expect(page.meta).toMatchObject({ total: 3, totalPages: 2 });
  });

  it('asks only for the kind the caller named, with the page', async () => {
    const { service, repo } = await harness();

    await service.listCertificationExpiries(
      { kind: 'VENDOR_FACILITY', state: 'EXPIRED', withinDays: 90, page: 2, limit: 5 },
      ADMIN,
    );

    const [filter, kinds, paging] = repo.findCertificationPage.mock.calls[0] ?? [];
    expect(filter?.state).toBe('EXPIRED');
    expect(kinds).toEqual(['VENDOR_FACILITY']);
    expect(paging).toEqual({ page: 2, limit: 5 });
  });

  it('computes marketplace analytics shares, AOV, payment cancellation rates, and review pulse', async () => {
    const { service } = await harness();

    const analytics = await service.getAnalytics({}, ADMIN);

    expect(analytics.financials.commissionMinor).toBe(800_000);
    expect(analytics.financials.currentAovMinor).toBe(500_000);
    expect(analytics.financials.escrowHoldingMinor).toBe(3_500_000);
    expect(analytics.categoryBreakdown[0]?.gmvShareBps).toBe(6000);
    expect(analytics.paymentMix[1]?.method).toBe('COD');
    expect(analytics.paymentMix[1]?.cancellationRateBps).toBe(2500);
    expect(analytics.reviewsPulse.averageRatingBps).toBe(475);
    expect(analytics.reviewsPulse.mediaRateBps).toBe(6000);
    expect(analytics.lossBreakdown.byCancelInitiator[0]?.shareBps).toBe(6667);
  });
});
