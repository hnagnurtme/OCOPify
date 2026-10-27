import { Test } from '@nestjs/testing';
import { describe, expect, it, vi, type Mock } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  VendorFinanceRepository,
  type Period,
  type PeriodTotals,
} from '@/modules/vendor-finance/vendor-finance.repository.js';
import { VendorFinanceService } from '@/modules/vendor-finance/vendor-finance.service.js';

const VENDOR_ID = '0b4a7b2e-7f74-4b0c-9a4e-3d8a0b6b1f21';

const OWNER: AuthContext = {
  id: '7b7b0a5e-9f6e-4f10-9a1a-1f1a1c0d2e33',
  jti: 'jti-1',
  email: 'chu@example.test',
  role: 'VENDOR_ADMIN',
  activeVendorId: VENDOR_ID,
  activeVendorRole: 'OWNER',
};

const STAFF: AuthContext = { ...OWNER, role: 'VENDOR_STAFF', activeVendorRole: 'STAFF' };

const PAYOUT_ROW = {
  id: 'entry-1',
  sequenceNo: 42,
  subOrderId: 'sub-1',
  subOrderCode: 'SO-0001',
  amountMinor: 920_000,
  balanceAfterMinor: 2_080_000,
  bankTransferRef: 'AUTO-ESCROW-PAYOUT-SO-0001',
  description: 'Chi trả doanh thu đơn SO-0001',
  createdAt: new Date('2026-02-10T03:00:00.000Z'),
};

interface Harness {
  service: VendorFinanceService;
  repo: {
    findCurrentBalanceMinor: ReturnType<typeof vi.fn>;
    sumHeldEarningsMinor: ReturnType<typeof vi.fn>;
    sumPeriodTotals: Mock<(vendorId: string, period: Period, tx: unknown) => Promise<PeriodTotals>>;
    sumPayoutAmountMinor: ReturnType<typeof vi.fn>;
    findRevenueSeries: ReturnType<typeof vi.fn>;
    findPayouts: ReturnType<typeof vi.fn>;
    findLedger: ReturnType<typeof vi.fn>;
  };
  runInVendorContext: ReturnType<typeof vi.fn>;
}

async function harness(): Promise<Harness> {
  const repo = {
    findCurrentBalanceMinor: vi.fn().mockResolvedValue(2_080_000),
    sumHeldEarningsMinor: vi.fn().mockResolvedValue(640_000),
    sumPeriodTotals: vi
      .fn<(vendorId: string, period: Period, tx: unknown) => Promise<PeriodTotals>>()
      .mockResolvedValue({
        revenueMinor: 3_000_000,
        commissionMinor: 240_000,
        netEarningMinor: 2_760_000,
        subOrderCount: 7,
      }),
    sumPayoutAmountMinor: vi.fn().mockResolvedValue(920_000),
    findRevenueSeries: vi.fn().mockResolvedValue([]),
    findPayouts: vi
      .fn()
      .mockResolvedValue({ items: [PAYOUT_ROW], total: 1, totalAmountMinor: 920_000 }),
    findLedger: vi.fn().mockResolvedValue({ items: [], total: 0 }),
  };

  /** The callback is run with a sentinel `tx`: nothing here touches Postgres. */
  const runInVendorContext = vi
    .fn()
    .mockImplementation(async (_vendorId: string, fn: (tx: unknown) => Promise<unknown>) => fn({}));

  const moduleRef = await Test.createTestingModule({
    providers: [
      VendorFinanceService,
      { provide: VendorFinanceRepository, useValue: repo },
      { provide: TransactionManager, useValue: { runInVendorContext } },
    ],
  }).compile();

  return { service: moduleRef.get(VendorFinanceService), repo, runInVendorContext };
}

describe('VendorFinanceService', () => {
  it('reports the four KPI figures and the payout rule as data', async () => {
    const { service } = await harness();

    const summary = await service.getSummary(
      { from: '2026-02-01T00:00:00+07:00', to: '2026-02-28T00:00:00+07:00' },
      OWNER,
    );

    expect(summary.availableBalanceMinor).toBe(2_080_000);
    expect(summary.heldEarningsMinor).toBe(640_000);
    expect(summary.periodRevenueMinor).toBe(3_000_000);
    expect(summary.periodCommissionMinor).toBe(240_000);
    expect(summary.periodPaidOutMinor).toBe(920_000);
    expect(summary.currencyCode).toBe('VND');
    // Not a period code: the notice states the mechanism that really governs
    // a payout (plan/08 §3.2).
    expect(summary.payoutPolicy).toEqual({
      holdHours: 72,
      requiresCodReconciliation: true,
      pausedByDispute: true,
    });
  });

  it('runs every read inside the shop access context', async () => {
    const { service, runInVendorContext } = await harness();

    await service.getSummary({}, OWNER);

    expect(runInVendorContext).toHaveBeenCalledTimes(1);
    expect(runInVendorContext.mock.calls[0]?.[0]).toBe(VENDOR_ID);
  });

  it('defaults the window to the last thirty days', async () => {
    const { service, repo } = await harness();

    await service.getSummary({}, OWNER);

    const captured = repo.sumPeriodTotals.mock.calls[0]?.[1];
    const spanMs = (captured?.to.getTime() ?? 0) - (captured?.from.getTime() ?? 0);
    expect(Math.round(spanMs / (24 * 60 * 60 * 1000))).toBe(30);
  });

  /*
   * Layer 2. `PoliciesGuard` asks the same question with a string subject,
   * which makes CASL drop the `{ vendorId }` condition; a regression that
   * loosened the route guard would still stop here.
   */
  it('refuses a STAFF session even after the route guard', async () => {
    const { service, runInVendorContext } = await harness();

    await expect(service.getSummary({}, STAFF)).rejects.toThrow(
      'Tài khoản không có quyền xem dòng tiền của gian hàng này',
    );
    expect(runInVendorContext).not.toHaveBeenCalled();
  });

  it('refuses a session not bound to any shop', async () => {
    const { service } = await harness();
    const { activeVendorId: removed, ...detached } = OWNER;
    expect(removed).toBe(VENDOR_ID);

    await expect(service.getSummary({}, detached)).rejects.toThrow(
      'Phiên làm việc chưa gắn với gian hàng nào',
    );
  });

  it('maps one ledger payout entry to one settled sub-order row', async () => {
    const { service } = await harness();

    const page = await service.listPayouts({ page: 1, limit: 20 }, OWNER);

    expect(page.items).toEqual([
      {
        id: 'entry-1',
        sequenceNo: 42,
        subOrderId: 'sub-1',
        subOrderCode: 'SO-0001',
        amountMinor: 920_000,
        balanceAfterMinor: 2_080_000,
        bankTransferRef: 'AUTO-ESCROW-PAYOUT-SO-0001',
        description: 'Chi trả doanh thu đơn SO-0001',
        settledAt: '2026-02-10T03:00:00.000Z',
      },
    ]);
    expect(page.meta).toEqual({
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
      totalAmountMinor: 920_000,
    });
  });

  /*
   * The number the payout table footers and the number the order side would
   * report have to be the same money. The real proof is the integration spec
   * against Postgres; this keeps the service from reshaping it on the way out.
   */
  it('totals the page meta from the whole filtered set, not the visible page', async () => {
    const { service, repo } = await harness();
    repo.findPayouts.mockResolvedValue({
      items: [PAYOUT_ROW],
      total: 3,
      totalAmountMinor: 2_300_000,
    });

    const page = await service.listPayouts({ page: 1, limit: 1 }, OWNER);

    expect(page.meta.totalPages).toBe(3);
    expect(page.meta.totalAmountMinor).toBe(2_300_000);
  });
});
