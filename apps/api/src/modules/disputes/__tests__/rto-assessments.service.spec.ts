import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type {
  DisputesRepository,
  RtoAssessmentRow,
} from '@/modules/disputes/disputes.repository.js';
import {
  RtoAssessmentNotFoundError,
  RtoAssessmentNotPendingError,
} from '@/modules/disputes/errors/disputes.errors.js';
import { RtoAssessmentsService } from '@/modules/disputes/rto-assessments.service.js';
import { settleRtoRefund, type FinancialLedgerService } from '@/modules/payments/index.js';

vi.mock('@/modules/payments/index.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  settleRtoRefund: vi.fn(),
}));

const settle = vi.mocked(settleRtoRefund);

/**
 * "Phân xử Cước phí RTO" without a database: the amounts each verdict writes
 * and the ledger lines it posts through `FinancialLedgerService`.
 */
const OFFICER: AuthContext = {
  id: '7b7b0a5e-9f6e-4f10-9a1a-1f1a1c0d2e33',
  jti: 'jti-1',
  email: 'dispute@example.test',
  role: 'PLATFORM_ADMIN',
  platformDesk: 'DISPUTE',
};

function rtoRow(overrides: Partial<RtoAssessmentRow> = {}): RtoAssessmentRow {
  return {
    id: 'rto-1',
    status: 'PENDING',
    deliveryAttempts: 3,
    outboundFeeMinor: 35_000,
    returnFeeMinor: 30_000,
    customerChargeMinor: null,
    carrierCompensationMinor: null,
    note: null,
    assessedAt: null,
    decideByAt: new Date('2026-11-08T03:00:00.000Z'),
    createdAt: new Date('2026-11-05T03:00:00.000Z'),
    shipmentId: 'ship-1',
    trackingCode: 'VNPOST-8812A',
    carrierCode: 'VNPOST',
    shippingStatus: 'RETURNED',
    shipmentAttempts: [],
    subOrderId: 'sub-1',
    subOrderCode: 'SO-1',
    subOrderEscrowStatus: 'HOLDING',
    orderId: 'order-1',
    orderCode: 'ORD-1',
    paymentMethod: 'VNPAY',
    vendorId: 'vendor-1',
    vendorName: 'HTX Mộc Châu',
    customerId: 'customer-1',
    customerName: 'Nguyễn Văn A',
    ...overrides,
  };
}

function build(row: RtoAssessmentRow | null = rtoRow()) {
  const repo = {
    findRtoById: vi.fn().mockResolvedValue(row),
    updateRtoAssessment: vi.fn().mockResolvedValue(undefined),
    insertAudit: vi.fn().mockResolvedValue(undefined),
    findCarrierCalls: vi.fn().mockResolvedValue([]),
    findTicketMessages: vi.fn().mockResolvedValue([]),
    findRtoPage: vi.fn().mockResolvedValue({ rows: row === null ? [] : [row], total: 1 }),
  };
  const tx = { marker: 'tx' };
  const txManager = {
    runAsAdmin: vi.fn(async (_reason: string, fn: (value: unknown) => Promise<unknown>) => fn(tx)),
  };
  const ledger = { appendFinancialEntry: vi.fn().mockResolvedValue({}) };
  const service = new RtoAssessmentsService(
    repo as unknown as DisputesRepository,
    txManager as unknown as TransactionManager,
    ledger as unknown as FinancialLedgerService,
  );
  return { service, repo, ledger, tx };
}

describe('RtoAssessmentsService.get', () => {
  it('reads one parcel without locking it, and 404s an unknown one', async () => {
    const { service, repo, tx } = build();
    await expect(service.get('rto-1', OFFICER)).resolves.toMatchObject({
      id: 'rto-1',
      disputedFeeMinor: 65_000,
    });
    expect(repo.findRtoById).toHaveBeenCalledWith('rto-1', tx);

    await expect(build(null).service.get('nope', OFFICER)).rejects.toThrow(
      RtoAssessmentNotFoundError,
    );
  });
});

describe('RtoAssessmentsService.assess', () => {
  beforeEach(() => {
    settle.mockReset();
  });

  it('settles a prepaid refund net of both legs on customer fault (DR-0057 A3)', async () => {
    settle.mockResolvedValue({ refundId: 'rf-1', chargedMinor: 65_000, refundedMinor: 135_000 });
    const { service, repo, ledger, tx } = build();
    await service.assess('rto-1', { verdict: 'CUSTOMER_FAULT' }, OFFICER);

    expect(repo.findRtoById).toHaveBeenCalledWith('rto-1', tx, true);
    expect(settle).toHaveBeenCalledWith(
      tx,
      ledger,
      expect.objectContaining({ subOrderId: 'sub-1', verdict: 'CUSTOMER_FAULT', feeMinor: 65_000 }),
    );
    expect(repo.updateRtoAssessment).toHaveBeenCalledWith(
      'rto-1',
      expect.objectContaining({
        status: 'CUSTOMER_FAULT',
        customerChargeMinor: 65_000,
        carrierCompensationMinor: null,
        assessedByActor: 'USER',
        assessedByUserId: OFFICER.id,
      }),
      tx,
    );
    // The charge moves inside settleRtoRefund; the service posts no carrier receivable.
    expect(ledger.appendFinancialEntry).not.toHaveBeenCalled();
    expect(repo.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RTO_ASSESSED',
        resourceId: 'rto-1',
        afterState: expect.objectContaining({
          refundId: 'rf-1',
          refundedMinor: 135_000,
          customerChargeMinor: 65_000,
          platformBorneFeeMinor: 0,
        }),
      }),
      tx,
    );
  });

  it('leaves the fee with the platform when there is no refund to net it from (COD, A6)', async () => {
    settle.mockResolvedValue(null);
    const { service, ledger, repo } = build(rtoRow({ paymentMethod: 'COD' }));
    await service.assess('rto-1', { verdict: 'CUSTOMER_FAULT' }, OFFICER);
    expect(ledger.appendFinancialEntry).not.toHaveBeenCalled();
    expect(repo.updateRtoAssessment).toHaveBeenCalledWith(
      'rto-1',
      expect.objectContaining({ status: 'CUSTOMER_FAULT', customerChargeMinor: 0 }),
      expect.anything(),
    );
    expect(repo.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        afterState: expect.objectContaining({ refundId: null, platformBorneFeeMinor: 65_000 }),
      }),
      expect.anything(),
    );
  });

  it('records a system ruling without a user (A4)', async () => {
    settle.mockResolvedValue(null);
    const { service, repo, tx } = build();
    await service.applyVerdict(
      tx as never,
      rtoRow(),
      'CUSTOMER_FAULT',
      { kind: 'SYSTEM_CRON' },
      'quá hạn',
    );
    expect(repo.updateRtoAssessment).toHaveBeenCalledWith(
      'rto-1',
      expect.objectContaining({ assessedByActor: 'SYSTEM_CRON', assessedByUserId: null }),
      tx,
    );
    expect(repo.insertAudit).toHaveBeenCalledWith(expect.objectContaining({ actorId: null }), tx);
  });

  it('books the carrier compensation as a receivable and refunds in full', async () => {
    settle.mockResolvedValue({ refundId: 'rf-1', chargedMinor: 0, refundedMinor: 200_000 });
    const { service, ledger, repo } = build();
    await service.assess('rto-1', { verdict: 'CARRIER_FAULT', note: 'Bưu tá báo sai' }, OFFICER);
    expect(ledger.appendFinancialEntry).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ direction: 'DEBIT', accountBucket: 'CARRIER_RECEIVABLE' }),
    );
    expect(ledger.appendFinancialEntry).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ direction: 'CREDIT', accountBucket: 'PLATFORM_SHIPPING_CLEARING' }),
    );
    expect(ledger.appendFinancialEntry).toHaveBeenCalledTimes(2);
    expect(repo.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        afterState: expect.objectContaining({
          ledgerPosted: true,
          refundedMinor: 200_000,
          platformBorneFeeMinor: null,
        }),
      }),
      expect.anything(),
    );
    expect(repo.updateRtoAssessment).toHaveBeenCalledWith(
      'rto-1',
      expect.objectContaining({
        status: 'CARRIER_FAULT',
        carrierCompensationMinor: 65_000,
        customerChargeMinor: null,
        note: 'Bưu tá báo sai',
      }),
      expect.anything(),
    );
  });

  it('404s an unknown row and 409s an assessed one without posting', async () => {
    await expect(
      build(null).service.assess('x', { verdict: 'CARRIER_FAULT' }, OFFICER),
    ).rejects.toBeInstanceOf(RtoAssessmentNotFoundError);

    const assessed = build(rtoRow({ status: 'CARRIER_FAULT' }));
    await expect(
      assessed.service.assess('rto-1', { verdict: 'CUSTOMER_FAULT' }, OFFICER),
    ).rejects.toBeInstanceOf(RtoAssessmentNotPendingError);
    expect(assessed.ledger.appendFinancialEntry).not.toHaveBeenCalled();
  });
});
