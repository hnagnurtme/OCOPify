import { describe, expect, it, vi } from 'vitest';

import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { AdminFinanceRepository } from '@/modules/admin-finance/admin-finance.repository.js';
import type { FinanceOperationsRepository } from '@/modules/admin-finance/finance-operations.repository.js';
import { FinanceOperationsService } from '@/modules/admin-finance/finance-operations.service.js';
import type { FinancePayoutsRepository } from '@/modules/admin-finance/finance-payouts.repository.js';
import { FinancePayoutsService } from '@/modules/admin-finance/finance-payouts.service.js';
import { FinanceTaxValidationJob } from '@/modules/admin-finance/finance-tax-validation.job.js';
import type { FinanceTaxRepository } from '@/modules/admin-finance/finance-tax.repository.js';
import { FinanceTaxService } from '@/modules/admin-finance/finance-tax.service.js';
import type { FinancialLedgerService } from '@/modules/payments/index.js';

/**
 * Decisions the write services own (DR-0045 §5–§7), against mocked
 * repositories and a mocked ledger. The SQL and the CHECKs run in
 * `admin-finance-writes.integration.spec.ts`.
 */

const ACTOR = '7b7b0a5e-9f6e-4f10-9a1a-1f1a1c0d2e33';

function txManager(): TransactionManager {
  const tx = {
    insert: vi.fn(() => ({ values: vi.fn().mockResolvedValue(undefined) })),
  };
  return {
    runAsAdmin: vi.fn((_reason: string, work: (t: unknown) => unknown) => work(tx)),
  } as unknown as TransactionManager;
}

function ledgerMock() {
  return {
    appendVendorEntry: vi.fn().mockResolvedValue({}),
    recordSubOrderEscrowRelease: vi.fn().mockResolvedValue(undefined),
    recordVendorPayout: vi.fn().mockResolvedValue(undefined),
  };
}

const ESCROW_ROW = {
  subOrderId: 's1',
  subOrderCode: 'SO-1',
  orderCode: 'OD-1',
  vendorId: 'v1',
  vendorName: 'HTX Một',
  payableMinor: 100_000,
  status: 'DELIVERED' as const,
  escrowStatus: 'FROZEN' as const,
  payoutStatus: 'HOLDING' as const,
  deliveredAt: null,
  escrowReleaseAt: null,
  holdAction: 'FINANCE_ESCROW_FROZEN',
  holdReason: 'Nghi gian lận',
};

function operations(overrides: Partial<Record<string, unknown>> = {}) {
  const repo = {
    lockSubOrder: vi.fn().mockResolvedValue({
      id: 's1',
      vendorId: 'v1',
      subOrderCode: 'SO-1',
      status: 'DELIVERED',
      escrowStatus: 'HOLDING',
      payoutStatus: 'HOLDING',
    }),
    findLatestHoldAction: vi.fn().mockResolvedValue('FINANCE_ESCROW_FROZEN'),
    countOpenClaims: vi.fn().mockResolvedValue(0),
    setEscrowStatus: vi.fn().mockResolvedValue(true),
    findRtoCharge: vi.fn(),
    ...overrides,
  };
  const reads = { findEscrowRowById: vi.fn().mockResolvedValue(ESCROW_ROW) };
  const ledger = ledgerMock();
  const service = new FinanceOperationsService(
    repo as unknown as FinanceOperationsRepository,
    reads as unknown as AdminFinanceRepository,
    ledger as unknown as FinancialLedgerService,
    txManager(),
  );
  return { service, repo, ledger };
}

describe('escrow freeze (Q50)', () => {
  it('freezes a held escrow and returns the row as the desk froze it', async () => {
    const { service, repo } = operations();
    const row = await service.freezeEscrow('s1', 'Nghi gian lận', ACTOR);
    expect(repo.setEscrowStatus).toHaveBeenCalledWith('s1', 'HOLDING', 'FROZEN', expect.anything());
    expect(row).toMatchObject({ holdSource: 'FINANCE', holdReason: 'Nghi gian lận' });
  });

  it('refuses to freeze an escrow that is not held', async () => {
    const { service, repo } = operations({
      lockSubOrder: vi.fn().mockResolvedValue({
        id: 's1',
        vendorId: 'v1',
        subOrderCode: 'SO-1',
        status: 'DELIVERED',
        escrowStatus: 'RELEASED',
        payoutStatus: 'PAID',
      }),
    });
    await expect(service.freezeEscrow('s1', 'Lý do dài', ACTOR)).rejects.toThrow();
    expect(repo.setEscrowStatus).not.toHaveBeenCalled();
  });

  it('will not lift a freeze the dispute desk placed', async () => {
    const { service, repo } = operations({
      lockSubOrder: vi.fn().mockResolvedValue({
        id: 's1',
        vendorId: 'v1',
        subOrderCode: 'SO-1',
        status: 'DISPUTED',
        escrowStatus: 'FROZEN',
        payoutStatus: 'HOLDING',
      }),
      findLatestHoldAction: vi.fn().mockResolvedValue(null),
    });
    await expect(service.unfreezeEscrow('s1', 'Đã xác minh', ACTOR)).rejects.toThrow(/tranh chấp/);
    expect(repo.setEscrowStatus).not.toHaveBeenCalled();
  });

  it('will not lift its own freeze while a refund or dispute is open', async () => {
    const { service, repo } = operations({
      lockSubOrder: vi.fn().mockResolvedValue({
        id: 's1',
        vendorId: 'v1',
        subOrderCode: 'SO-1',
        status: 'DELIVERED',
        escrowStatus: 'FROZEN',
        payoutStatus: 'HOLDING',
      }),
      countOpenClaims: vi.fn().mockResolvedValue(1),
    });
    await expect(service.unfreezeEscrow('s1', 'Đã xác minh', ACTOR)).rejects.toThrow();
    expect(repo.setEscrowStatus).not.toHaveBeenCalled();
  });
});

describe('RTO debt (4d)', () => {
  const charge = {
    shipmentId: 'sh1',
    trackingCode: 'VN1',
    carrierCode: 'MOCK',
    subOrderId: 's1',
    subOrderCode: 'SO-1',
    orderId: 'o1',
    orderCode: 'OD-1',
    vendorId: 'v1',
    vendorName: 'HTX',
    shippingStatus: 'RETURNED',
    shippingFeeMinor: 25_000,
    outboundFeeMinor: null,
    returnFeeMinor: null,
    assessmentStatus: null,
    customerChargeMinor: null,
    debtRecordedAt: null,
    debtAmountMinor: null,
    returnedAt: new Date('2026-11-01T00:00:00.000Z'),
  };

  it('never books an RTO debt on the shop, whatever the verdict (DR-0057 A6)', async () => {
    for (const assessmentStatus of [null, 'CUSTOMER_FAULT']) {
      const { service, ledger } = operations({
        findRtoCharge: vi.fn().mockResolvedValue({ ...charge, assessmentStatus }),
      });
      await expect(service.recordRtoDebt('sh1', ACTOR)).rejects.toThrow(/không ghi nợ gian hàng/);
      expect(ledger.appendVendorEntry).not.toHaveBeenCalled();
    }
  });

  it('does not charge the shop when the carrier was at fault', async () => {
    const { service, ledger } = operations({
      findRtoCharge: vi.fn().mockResolvedValue({ ...charge, assessmentStatus: 'CARRIER_FAULT' }),
    });
    await expect(service.recordRtoDebt('sh1', ACTOR)).rejects.toThrow(/đơn vị vận chuyển/);
    expect(ledger.appendVendorEntry).not.toHaveBeenCalled();
  });
});

describe('payout approval (4c)', () => {
  const batch = {
    id: 'b1',
    batchCode: 'KCT-20261031-3F9A',
    periodStart: '2026-10-01',
    periodEnd: '2026-10-31',
    status: 'PENDING_APPROVAL',
    itemCount: 1,
    totalNetMinor: 92_000,
    currencyCode: 'VND',
    lockedAt: new Date(),
    lockedByUserId: ACTOR,
    approvedAt: null,
    approvedByUserId: null,
    paidAt: null,
    note: null,
    createdByUserId: ACTOR,
    createdAt: new Date(),
    updatedAt: new Date(),
    paidNetMinor: 0,
    pendingItemCount: 1,
  };
  const item = {
    id: '0b4a7b2e-7f74-4b0c-9a4e-3d8a0b6b1f21',
    batchId: 'b1',
    vendorId: 'v1',
    vendorName: 'HTX',
    status: 'PENDING',
    orderCount: 1,
    grossAmountMinor: 100_000,
    commissionAmountMinor: 8_000,
    deductionAmountMinor: 0,
    netAmountMinor: 92_000,
    beneficiaryBankCode: 'VCB',
    beneficiaryBankName: 'Vietcombank',
    beneficiaryAccountNumber: '0123456789',
    beneficiaryAccountHolder: 'HTX',
    paymentOrderCode: null,
    approvedAt: null,
    paidAt: null,
    note: null,
  };

  function payouts(overrides: Partial<Record<string, unknown>> = {}) {
    const repo = {
      findBatch: vi.fn().mockResolvedValue(batch),
      findItems: vi.fn().mockResolvedValue([item]),
      lockItems: vi.fn().mockResolvedValue([item]),
      findRefundShares: vi.fn().mockResolvedValue(new Map()),
      lockLineSubOrders: vi.fn().mockResolvedValue([
        {
          subOrder: {
            id: 's1',
            subOrderCode: 'SO-1',
            escrowStatus: 'HOLDING',
            payoutStatus: 'PROCESSING',
            vendorNetEarningMinor: 92_000,
          },
          order: { id: 'o1' },
        },
      ]),
      markSubOrderPaid: vi.fn().mockResolvedValue(true),
      markItemPaid: vi.fn().mockResolvedValue(undefined),
      markItemsStatus: vi.fn().mockResolvedValue(undefined),
      settleBatchStatus: vi.fn().mockResolvedValue(undefined),
      ...overrides,
    };
    const ledger = ledgerMock();
    const service = new FinancePayoutsService(
      repo as unknown as FinancePayoutsRepository,
      ledger as unknown as FinancialLedgerService,
      txManager(),
    );
    return { service, repo, ledger };
  }

  it('names the batch that already covers the period instead of drawing a second one', async () => {
    const findEligibleSubOrders = vi.fn();
    const { service } = payouts({
      findLiveBatchCode: vi.fn().mockResolvedValue('KCT-20261229-432C'),
      findEligibleSubOrders,
    });
    await expect(
      service.createBatch({ periodStart: '2026-11-01', periodEnd: '2026-12-29' }, ACTOR),
    ).rejects.toThrow(/KCT-20261229-432C/);
    expect(findEligibleSubOrders).not.toHaveBeenCalled();
  });

  it('pays an approved line: escrow release and payout booked with the payment order code', async () => {
    const { service, repo, ledger } = payouts();
    await service.decide('b1', { itemIds: [item.id], decision: 'APPROVE' }, ACTOR);
    expect(repo.markSubOrderPaid).toHaveBeenCalledWith('s1', expect.anything());
    expect(ledger.recordSubOrderEscrowRelease).toHaveBeenCalledTimes(1);
    expect(ledger.recordVendorPayout).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ bankTransferRef: 'UNC-20261031-3F9A-0B4A7B2E' }),
    );
    expect(repo.markItemPaid).toHaveBeenCalledWith(
      item.id,
      expect.objectContaining({ paymentOrderCode: 'UNC-20261031-3F9A-0B4A7B2E' }),
      expect.anything(),
    );
    expect(repo.settleBatchStatus).toHaveBeenCalledWith('b1', ACTOR, expect.anything());
  });

  it('spreads the shipping debt over the sub-orders of the line', async () => {
    const line = (id: string, vendorNetEarningMinor: number) => ({
      subOrder: {
        id,
        subOrderCode: id,
        escrowStatus: 'HOLDING',
        payoutStatus: 'PROCESSING',
        vendorNetEarningMinor,
      },
      order: { id: 'o1' },
    });
    const { service, ledger } = payouts({
      lockItems: vi
        .fn()
        .mockResolvedValue([{ ...item, deductionAmountMinor: 50_000, netAmountMinor: 42_000 }]),
      lockLineSubOrders: vi.fn().mockResolvedValue([line('s1', 40_000), line('s2', 52_000)]),
    });
    await service.decide('b1', { itemIds: [item.id], decision: 'APPROVE' }, ACTOR);
    expect(
      ledger.recordVendorPayout.mock.calls.map(
        (call) => (call[1] as { deductionMinor: number }).deductionMinor,
      ),
    ).toEqual([40_000, 10_000]);
  });

  it('refuses to pay when the goods no longer cover the deduction', async () => {
    const { service, repo } = payouts({
      lockItems: vi.fn().mockResolvedValue([{ ...item, deductionAmountMinor: 50_000 }]),
      lockLineSubOrders: vi.fn().mockResolvedValue([
        {
          subOrder: {
            id: 's1',
            subOrderCode: 'SO-1',
            escrowStatus: 'HOLDING',
            payoutStatus: 'PROCESSING',
            vendorNetEarningMinor: 40_000,
          },
          order: { id: 'o1' },
        },
      ]),
    });
    await expect(
      service.decide('b1', { itemIds: [item.id], decision: 'APPROVE' }, ACTOR),
    ).rejects.toThrow(/cấn trừ/);
    expect(repo.markItemPaid).not.toHaveBeenCalled();
  });

  it('refuses a draft batch: figures must be locked first', async () => {
    const { service, ledger } = payouts({
      findBatch: vi.fn().mockResolvedValue({ ...batch, status: 'DRAFT' }),
    });
    await expect(
      service.decide('b1', { itemIds: [item.id], decision: 'APPROVE' }, ACTOR),
    ).rejects.toThrow(/khoá số liệu/);
    expect(ledger.recordVendorPayout).not.toHaveBeenCalled();
  });

  it('refuses a line without a complete beneficiary account', async () => {
    const { service, ledger } = payouts({
      lockItems: vi.fn().mockResolvedValue([{ ...item, beneficiaryAccountNumber: null }]),
    });
    await expect(
      service.decide('b1', { itemIds: [item.id], decision: 'APPROVE' }, ACTOR),
    ).rejects.toThrow(/thụ hưởng/);
    expect(ledger.recordVendorPayout).not.toHaveBeenCalled();
  });

  it('refuses to pay a line whose sub-order was frozen after drawing', async () => {
    const { service, ledger } = payouts({
      findRefundShares: vi.fn().mockResolvedValue(new Map()),
      lockLineSubOrders: vi.fn().mockResolvedValue([
        {
          subOrder: {
            id: 's1',
            subOrderCode: 'SO-1',
            escrowStatus: 'FROZEN',
            payoutStatus: 'PROCESSING',
          },
          order: { id: 'o1' },
        },
      ]),
    });
    await expect(
      service.decide('b1', { itemIds: [item.id], decision: 'APPROVE' }, ACTOR),
    ).rejects.toThrow(/phong tỏa/);
    expect(ledger.recordVendorPayout).not.toHaveBeenCalled();
  });

  it('parks lines on hold with the note, without touching the ledger', async () => {
    const { service, repo, ledger } = payouts();
    await service.decide(
      'b1',
      { itemIds: [item.id], decision: 'HOLD', note: 'Chờ đối chiếu' },
      ACTOR,
    );
    expect(repo.markItemsStatus).toHaveBeenCalledWith(
      [item.id],
      'ON_HOLD',
      'Chờ đối chiếu',
      expect.anything(),
    );
    expect(ledger.recordVendorPayout).not.toHaveBeenCalled();
  });
});

describe('tax data check (4e)', () => {
  function taxService() {
    const values = vi.fn().mockResolvedValue(undefined);
    const tx = { insert: vi.fn(() => ({ values })) };
    const manager = {
      runAsAdmin: vi.fn((_reason: string, work: (t: unknown) => unknown) => work(tx)),
    } as unknown as TransactionManager;
    const repo = {
      findTaxSubjects: vi.fn().mockResolvedValue([
        {
          vendorId: 'v1',
          entityType: 'COOPERATIVE',
          taxId: '0101234567001',
          addressProvince: 'Huế',
          addressWard: null,
          addressDetail: '1 Lê Lợi',
          applicationId: 'a1',
          legalRepCccd: '001234567890',
          bankCode: 'VCB',
          bankAccountNumber: '0123456789',
          bankAccountHolder: 'HTX MOT',
        },
      ]),
      insertIssues: vi.fn().mockResolvedValue(0),
      findOpenIssueKeys: vi
        .fn()
        .mockResolvedValue([
          { id: 'i1', vendorId: 'v1', field: 'TAX_ID', issueCode: 'TAX_ID_INVALID_FORMAT' },
        ]),
      closeIssues: vi.fn().mockResolvedValue(['i1']),
      countOpenIssues: vi.fn().mockResolvedValue(0),
    };
    const service = new FinanceTaxService(repo as unknown as FinanceTaxRepository, manager);
    return { service, repo, tx, values };
  }

  it('closes what the data no longer shows and audits the run in the same transaction', async () => {
    const { service, repo, tx, values } = taxService();
    const run = await service.runValidation('2026-Q4', ACTOR);

    expect(run).toEqual({
      quarter: '2026-Q4',
      checkedVendorCount: 1,
      newIssueCount: 0,
      resolvedIssueCount: 1,
      openIssueCount: 0,
    });
    expect(repo.closeIssues).toHaveBeenCalledWith(
      ['i1'],
      'RESOLVED',
      expect.any(String),
      ACTOR,
      tx,
    );
    expect(tx.insert).toHaveBeenCalledTimes(1);
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: ACTOR,
        vendorId: null,
        action: 'FINANCE_TAX_VALIDATION_RUN',
        resourceType: 'TaxValidationRun',
        resourceId: '2026-Q4',
        afterState: { ...run, resolvedIssueIds: ['i1'] },
      }),
    );
  });

  it('lets the sweep job open issues only, with no resolver and no audit row', async () => {
    const { service, repo, tx } = taxService();
    await service.sweepValidation('2026-Q4');
    expect(repo.closeIssues).not.toHaveBeenCalled();
    expect(tx.insert).not.toHaveBeenCalled();
  });
});

describe('tax data sweep job (4e)', () => {
  it('sweeps the current Vietnamese quarter and swallows a failure', async () => {
    const tax = {
      sweepValidation: vi
        .fn()
        .mockResolvedValueOnce({
          quarter: '2027-Q1',
          checkedVendorCount: 3,
          newIssueCount: 2,
          resolvedIssueCount: 0,
          openIssueCount: 5,
        })
        .mockRejectedValueOnce(new Error('db down')),
    };
    const job = new FinanceTaxValidationJob(tax as unknown as FinanceTaxService);
    expect(await job.sweep(new Date('2026-12-31T18:00:00.000Z'))).toBe(2);
    expect(tax.sweepValidation).toHaveBeenCalledWith('2027-Q1');
    expect(await job.sweep(new Date('2026-12-31T18:00:00.000Z'))).toBe(0);
  });
});
