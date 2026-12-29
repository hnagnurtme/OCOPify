import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';

import { TransactionManager } from '@/core/database/transaction.manager.js';
import { MAX_PERIOD_DAYS, MS_PER_DAY } from '@/modules/admin-finance/admin-finance.constants.js';
import {
  AdminFinanceRepository,
  type EscrowDbRow,
  type RefundDbRow,
} from '@/modules/admin-finance/admin-finance.repository.js';
import {
  AdminFinanceService,
  densify,
  holdOf,
  lastDaysOf,
  previousPeriodOf,
  refundWaitingStep,
  resolvePeriod,
} from '@/modules/admin-finance/admin-finance.service.js';

/**
 * No database here: the repository is a mock, so these tests prove what the
 * service owns (windows, day list, gaps, paging, mapping). The SQL is covered
 * by `admin-finance.integration.spec.ts` against the migrated test database.
 */
async function harness() {
  const repo = {
    findPeriodTotals: vi
      .fn()
      .mockResolvedValueOnce({ transactionVolumeMinor: 500_000, serviceRevenueMinor: 40_000 })
      .mockResolvedValueOnce({ transactionVolumeMinor: 250_000, serviceRevenueMinor: 50_000 }),
    findEscrowBalance: vi.fn().mockResolvedValue({
      heldMinor: 300_000,
      heldCount: 3,
      frozenMinor: 100_000,
      frozenCount: 1,
    }),
    findPayoutForecast: vi
      .fn()
      .mockResolvedValue({ amountMinor: 92_000, subOrderCount: 1, vendorCount: 1 }),
    findQueue: vi.fn().mockResolvedValue({ openRefundCount: 2, vendorsMissingTaxIdCount: 1 }),
    findRecentEscrowActivity: vi.fn().mockResolvedValue([
      {
        id: 'e1',
        entryType: 'ESCROW_RELEASE_TO_VENDOR',
        direction: 'DEBIT',
        amountMinor: 100_000,
        occurredAt: new Date('2026-11-05T03:00:00.000Z'),
        subOrderCode: 'SO-1',
        vendorId: 'v1',
        vendorName: 'HTX Một',
      },
      {
        id: 'e2',
        entryType: 'PAYMENT_IN_ESCROW',
        direction: 'CREDIT',
        amountMinor: 200_000,
        occurredAt: new Date('2026-11-05T02:00:00.000Z'),
        subOrderCode: null,
        vendorId: null,
        vendorName: null,
      },
    ]),
    findEscrowFlow: vi.fn().mockResolvedValue([]),
    findEscrowPage: vi.fn(),
    findRefundPage: vi.fn(),
  };
  const runAsAdmin = vi
    .fn()
    .mockImplementation(async (_reason: string, fn: (tx: unknown) => Promise<unknown>) => fn({}));

  const moduleRef = await Test.createTestingModule({
    providers: [
      AdminFinanceService,
      { provide: AdminFinanceRepository, useValue: repo },
      { provide: TransactionManager, useValue: { runAsAdmin } },
    ],
  }).compile();

  return { service: moduleRef.get(AdminFinanceService), repo, runAsAdmin };
}

describe('periods', () => {
  it('defaults to thirty days ending now and swaps a reversed pair', () => {
    const now = new Date('2026-11-06T00:00:00.000Z');
    const period = resolvePeriod(undefined, undefined, now);
    expect(period.to).toEqual(now);
    expect(now.getTime() - period.from.getTime()).toBe(30 * MS_PER_DAY);

    const swapped = resolvePeriod('2026-11-02T00:00:00Z', '2026-11-01T00:00:00Z', now);
    expect(swapped.from.toISOString()).toBe('2026-11-01T00:00:00.000Z');
  });

  it('refuses a window longer than the ceiling', () => {
    const now = new Date('2026-11-06T00:00:00.000Z');
    const from = new Date(now.getTime() - (MAX_PERIOD_DAYS + 1) * MS_PER_DAY).toISOString();
    expect(() => resolvePeriod(from, undefined, now)).toThrow();
  });

  it('takes the previous period of the same length ending where the current starts', () => {
    const previous = previousPeriodOf({
      from: new Date('2026-11-01T00:00:00Z'),
      to: new Date('2026-11-08T00:00:00Z'),
    });
    expect(previous.from.toISOString()).toBe('2026-10-25T00:00:00.000Z');
    expect(previous.to.toISOString()).toBe('2026-11-01T00:00:00.000Z');
  });
});

describe('escrow flow days', () => {
  it('lists the last N Vietnamese days, today last, as a window on +07:00 midnights', () => {
    // 23:30 UTC on 5 Nov is already 6 Nov in Vietnam.
    const { period, days } = lastDaysOf(7, new Date('2026-11-05T23:30:00.000Z'));
    expect(days).toEqual([
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
    ]);
    expect(period.from.toISOString()).toBe('2026-10-30T17:00:00.000Z');
    expect(period.to.toISOString()).toBe('2026-11-06T17:00:00.000Z');
  });

  it('fills a quiet day with zeroes and drops a day outside the list', () => {
    const points = densify(
      ['2026-11-01', '2026-11-02'],
      [
        { day: '2026-11-02', inflowMinor: 10, releasedMinor: 4 },
        { day: '2026-10-01', inflowMinor: 99, releasedMinor: 99 },
      ],
    );
    expect(points).toEqual([
      { day: '2026-11-01', inflowMinor: 0, releasedMinor: 0 },
      { day: '2026-11-02', inflowMinor: 10, releasedMinor: 4 },
    ]);
  });
});

describe('AdminFinanceService', () => {
  it('assembles the summary from both periods and the "now" figures, in admin mode', async () => {
    const { service, repo, runAsAdmin } = await harness();

    const summary = await service.getSummary({
      from: '2026-11-01T00:00:00+07:00',
      to: '2026-11-07T00:00:00+07:00',
    });

    expect(runAsAdmin).toHaveBeenCalledWith('finance:summary', expect.any(Function));
    expect(repo.findRecentEscrowActivity).toHaveBeenCalledWith(5, {});
    expect(summary.current.transactionVolumeMinor).toBe(500_000);
    expect(summary.previous.serviceRevenueMinor).toBe(50_000);
    expect(summary.previousPeriod.to).toBe(summary.period.from);
    expect(summary.escrow.frozenCount).toBe(1);
    expect(summary.queue.openRefundCount).toBe(2);
    expect(summary.recentActivity[0]).toEqual({
      id: 'e1',
      entryType: 'ESCROW_RELEASE_TO_VENDOR',
      direction: 'DEBIT',
      amountMinor: 100_000,
      occurredAt: '2026-11-05T03:00:00.000Z',
      subOrderCode: 'SO-1',
      vendor: { id: 'v1', name: 'HTX Một' },
    });
    expect(summary.recentActivity[1]?.vendor).toBeNull();
  });

  it('returns a dense escrow flow of the requested length', async () => {
    const { service } = await harness();
    const flow = await service.getEscrowFlow({ days: 7 });
    expect(flow.points).toHaveLength(7);
    expect(flow.timeZone).toBe('Asia/Ho_Chi_Minh');
  });

  it('pages the escrow list and maps dates to ISO strings', async () => {
    const { service, repo } = await harness();
    const row: EscrowDbRow = {
      subOrderId: 's1',
      subOrderCode: 'SO-1',
      orderCode: 'OD-1',
      vendorId: 'v1',
      vendorName: 'HTX Một',
      payableMinor: 450_000,
      status: 'DELIVERED',
      escrowStatus: 'HOLDING',
      payoutStatus: 'HOLDING',
      deliveredAt: new Date('2026-11-04T03:30:00.000Z'),
      escrowReleaseAt: null,
      holdAction: null,
      holdReason: null,
    };
    repo.findEscrowPage.mockResolvedValue({ rows: [row], total: 41 });

    const page = await service.listEscrow({ page: 2, limit: 20, escrowStatus: 'HOLDING' });

    expect(repo.findEscrowPage).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, limit: 20, escrowStatus: 'HOLDING' }),
      {},
    );
    expect(page.meta).toEqual({ page: 2, limit: 20, total: 41, totalPages: 3 });
    expect(page.items[0]).toMatchObject({
      vendor: { id: 'v1', name: 'HTX Một' },
      deliveredAt: '2026-11-04T03:30:00.000Z',
      escrowReleaseAt: null,
    });
  });

  it('pages the refund list, with no vendor when the refund names none', async () => {
    const { service, repo } = await harness();
    const row: RefundDbRow = {
      id: 'r1',
      refundCode: 'RF-1',
      orderCode: 'OD-1',
      subOrderCode: null,
      vendorId: null,
      vendorName: null,
      amountMinor: 120_000,
      reason: 'QUALITY_DISPUTE',
      status: 'PENDING',
      isReturnRequired: false,
      destinationType: 'ORIGINAL_PAYMENT',
      notes: null,
      createdAt: new Date('2026-11-05T00:00:00.000Z'),
      processedAt: null,
      refundScope: 'FULL',
      prorataBasisMinor: null,
      vendorBorneMinor: null,
      platformBorneMinor: null,
      commissionRateBps: null,
      subOrderPayableMinor: null,
      disputeStatus: 'PENDING',
      returnShippingStatus: null,
    };
    repo.findRefundPage.mockResolvedValue({ rows: [row], total: 0 });

    const page = await service.listRefunds({ page: 1, limit: 20 });

    expect(page.meta.totalPages).toBe(0);
    expect(page.items[0]).toMatchObject({ vendor: null, createdAt: '2026-11-05T00:00:00.000Z' });
    expect(page.items[0]?.waitingOn).toBe('DISPUTE_DECISION');
  });

  it.each([
    ['PROCESSING', 'GOODS_RETURNED', 'PENDING', 'DELIVERED', 'DISPUTE_DECISION'],
    ['PROCESSING', 'GOODS_RETURNED', 'RETRIEVING', 'READY_TO_PICK', 'RETURN_PICKUP'],
    ['PROCESSING', 'GOODS_RETURNED', 'RETRIEVING', 'IN_TRANSIT', 'RETURN_TRANSIT'],
    ['PROCESSING', 'GOODS_RETURNED', 'RETRIEVING', 'DELIVERED', 'VENDOR_RECEIPT'],
    ['PENDING', 'RTO_RETURNED', null, null, 'RTO_VERDICT'],
    ['PENDING', 'USER_CANCEL', null, null, null],
    ['SUCCEEDED', 'GOODS_RETURNED', 'APPROVED_WITH_RETURN', 'DELIVERED', null],
    ['FAILED', 'RTO_RETURNED', null, null, null],
  ] as const)(
    'names the step a %s %s refund waits for (dispute %s, return leg %s): %s',
    (status, reason, disputeStatus, returnShippingStatus, expected) => {
      expect(refundWaitingStep({ status, reason, disputeStatus, returnShippingStatus })).toBe(
        expected,
      );
    },
  );

  it('tells a desk freeze from a dispute freeze (Q50)', () => {
    expect(
      holdOf({
        escrowStatus: 'FROZEN',
        holdAction: 'FINANCE_ESCROW_FROZEN',
        holdReason: 'Nghi gian lận',
      }),
    ).toEqual({ holdSource: 'FINANCE', holdReason: 'Nghi gian lận' });
    expect(
      holdOf({ escrowStatus: 'FROZEN', holdAction: 'FINANCE_ESCROW_UNFROZEN', holdReason: 'x' }),
    ).toEqual({ holdSource: 'OTHER', holdReason: null });
    expect(holdOf({ escrowStatus: 'FROZEN', holdAction: null, holdReason: null })).toEqual({
      holdSource: 'OTHER',
      holdReason: null,
    });
    expect(
      holdOf({ escrowStatus: 'HOLDING', holdAction: 'FINANCE_ESCROW_FROZEN', holdReason: 'x' }),
    ).toEqual({ holdSource: null, holdReason: null });
  });
});
