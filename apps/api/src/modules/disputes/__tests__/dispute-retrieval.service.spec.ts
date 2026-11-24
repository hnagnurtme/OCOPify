import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TransactionManager } from '@/core/database/transaction.manager.js';
import { DisputeRetrievalService } from '@/modules/disputes/dispute-retrieval.service.js';
import type { DisputeCaseRow, DisputesRepository } from '@/modules/disputes/disputes.repository.js';
import {
  DisputeRetrievalNotArrivedError,
  DisputeRetrievalNotFoundError,
} from '@/modules/disputes/errors/disputes.errors.js';
import { releaseReservations } from '@/modules/logistics/index.js';
import type { FinancialLedgerService, RefundService } from '@/modules/payments/index.js';

vi.mock('@/modules/logistics/index.js', () => ({ releaseReservations: vi.fn() }));
const release = vi.mocked(releaseReservations);

const NOW = new Date('2026-11-24T00:00:00.000Z');
const HOUR = 60 * 60 * 1000;

function row(overrides: Partial<DisputeCaseRow> = {}): DisputeCaseRow {
  const value = {
    id: 'dsp-1',
    status: 'RETRIEVING',
    refundId: 'refund-1',
    refundStatus: 'PROCESSING',
    subOrderId: 'sub-1',
    subOrderCode: 'SO-1',
    orderCode: 'ORD-1',
    vendorId: 'vendor-1',
    customerId: 'buyer-1',
    returnShipmentId: 'return-1',
    returnShippingStatus: 'DELIVERED',
    returnDeliveredAt: new Date(NOW.getTime() - HOUR),
    returnReceivedAt: null,
    retrievalPickByAt: new Date(NOW.getTime() - 40 * HOUR),
    vendorReviewByAt: null,
    decideByAt: null,
    ...overrides,
  };
  return value as DisputeCaseRow;
}

function build(caseRow: DisputeCaseRow | null = row()) {
  const repo = {
    findRetrievingCaseId: vi.fn().mockResolvedValue(caseRow?.id ?? null),
    lockDispute: vi.fn().mockResolvedValue(true),
    findCaseById: vi.fn().mockResolvedValue(caseRow),
    markShipmentReceived: vi.fn().mockResolvedValue(undefined),
    reopenCase: vi.fn().mockResolvedValue(undefined),
    closeRetrieval: vi.fn().mockResolvedValue(undefined),
    setVendorReviewDeadline: vi.fn().mockResolvedValue(undefined),
    cancelShipment: vi.fn().mockResolvedValue(undefined),
    updateDecision: vi.fn().mockResolvedValue(undefined),
    insertAudit: vi.fn().mockResolvedValue(undefined),
    findShipmentById: vi.fn().mockResolvedValue({
      id: 'return-1',
      vendorId: 'vendor-1',
      orderId: 'order-1',
      subOrderId: 'sub-1',
      trackingCode: 'TH-1',
      shippingFeeMinor: 30_000,
    }),
  };
  const tx = { marker: 'tx' };
  const txManager = {
    runAsAdmin: vi.fn(async (_r: string, fn: (value: unknown) => Promise<unknown>) => fn(tx)),
  };
  const refunds = { resolveDisputeInTx: vi.fn().mockResolvedValue({}) };
  const ledger = { appendVendorEntry: vi.fn().mockResolvedValue({}) };
  const service = new DisputeRetrievalService(
    repo as unknown as DisputesRepository,
    txManager as unknown as TransactionManager,
    refunds as unknown as RefundService,
    ledger as unknown as FinancialLedgerService,
  );
  return { service, repo, refunds, ledger, tx };
}

describe('DisputeRetrievalService.receive (DR-0057 B3, B4)', () => {
  beforeEach(() => {
    release.mockReset();
  });

  it('settles the refund, restocks and closes the case when the goods can be sold again', async () => {
    const { service, repo, refunds, ledger, tx } = build();
    await service.receive('sub-1', 'RESELLABLE', { kind: 'VENDOR', userId: 'u-1' }, null);

    expect(repo.markShipmentReceived).toHaveBeenCalledWith(
      'return-1',
      'RESELLABLE',
      expect.any(Date),
      tx,
    );
    expect(release).toHaveBeenCalledWith(tx, 'sub-1', expect.objectContaining({ restock: true }));
    expect(refunds.resolveDisputeInTx).toHaveBeenCalledWith(tx, 'refund-1', {
      approved: true,
      returnGoods: true,
    });
    expect(repo.closeRetrieval).toHaveBeenCalledWith('dsp-1', expect.any(Date), tx);
    // DR-0057 C3: the retrieval leg is the shop's debt.
    expect(ledger.appendVendorEntry).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        entryType: 'SHIPPING_DEBT_RETURN',
        direction: 'DEBIT',
        amountMinor: 30_000,
        dedupeKey: 'SHIPPING_DEBT_RETRIEVAL:SHIPMENT:return-1',
      }),
    );
    expect(repo.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: 'u-1', action: 'DISPUTE_RETRIEVAL_RECEIVED' }),
      tx,
    );
  });

  it('does not restock discarded goods', async () => {
    const { service } = build();
    await service.receive('sub-1', 'DISCARDED', { kind: 'VENDOR', userId: 'u-1' }, null);
    expect(release).toHaveBeenCalledWith(
      expect.anything(),
      'sub-1',
      expect.objectContaining({ restock: false }),
    );
  });

  it('sends a mismatch back to the desk with the money still frozen', async () => {
    const { service, repo, refunds, ledger } = build();
    await service.receive('sub-1', 'MISMATCH', { kind: 'VENDOR', userId: 'u-1' }, 'Sai hàng');
    expect(ledger.appendVendorEntry).not.toHaveBeenCalled();
    expect(repo.reopenCase).toHaveBeenCalledWith(
      'dsp-1',
      expect.any(Date),
      expect.any(Date),
      expect.anything(),
    );
    expect(refunds.resolveDisputeInTx).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
  });

  it('refuses before the goods arrived', async () => {
    const { service } = build(row({ returnShippingStatus: 'IN_TRANSIT' }));
    await expect(
      service.receive('sub-1', 'RESELLABLE', { kind: 'VENDOR', userId: 'u-1' }, null),
    ).rejects.toBeInstanceOf(DisputeRetrievalNotArrivedError);
  });

  it('refuses a sub-order with no open retrieval', async () => {
    const { service } = build(null);
    await expect(
      service.receive('sub-1', 'RESELLABLE', { kind: 'VENDOR', userId: 'u-1' }, null),
    ).rejects.toBeInstanceOf(DisputeRetrievalNotFoundError);
  });
});

describe('DisputeRetrievalService.sweep (DR-0057 B5, B6)', () => {
  beforeEach(() => {
    release.mockReset();
  });

  it('rejects the claim when the courier never picked the goods up in 48 hours', async () => {
    const { service, repo, refunds, tx } = build(
      row({ returnShippingStatus: 'READY_TO_PICK', returnDeliveredAt: null }),
    );
    expect(await service.sweep('dsp-1', NOW)).toBe(true);
    expect(refunds.resolveDisputeInTx).toHaveBeenCalledWith(
      tx,
      'refund-1',
      expect.objectContaining({ approved: false }),
    );
    expect(repo.cancelShipment).toHaveBeenCalledWith('return-1', NOW, tx);
    expect(repo.updateDecision).toHaveBeenCalledWith(
      'dsp-1',
      expect.objectContaining({
        status: 'REJECTED',
        decidedByActor: 'SYSTEM_CRON',
        decidedByUserId: null,
      }),
      tx,
    );
  });

  it('starts the vendor review clock when the goods arrive', async () => {
    const { service, repo, tx } = build();
    expect(await service.sweep('dsp-1', NOW)).toBe(true);
    expect(repo.setVendorReviewDeadline).toHaveBeenCalledWith(
      'dsp-1',
      new Date(NOW.getTime() - HOUR + 48 * HOUR),
      tx,
    );
  });

  it('confirms for a silent vendor as discarded after 48 hours', async () => {
    const { service, refunds, repo } = build(
      row({ vendorReviewByAt: new Date(NOW.getTime() - HOUR) }),
    );
    expect(await service.sweep('dsp-1', NOW)).toBe(true);
    expect(repo.markShipmentReceived).toHaveBeenCalledWith(
      'return-1',
      'DISCARDED',
      NOW,
      expect.anything(),
    );
    expect(refunds.resolveDisputeInTx).toHaveBeenCalled();
    expect(repo.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: null }),
      expect.anything(),
    );
  });

  it('does nothing while every deadline is still ahead', async () => {
    const { service, refunds, repo } = build(
      row({ vendorReviewByAt: new Date(NOW.getTime() + HOUR) }),
    );
    expect(await service.sweep('dsp-1', NOW)).toBe(false);
    expect(refunds.resolveDisputeInTx).not.toHaveBeenCalled();
    expect(repo.setVendorReviewDeadline).not.toHaveBeenCalled();
  });
});
