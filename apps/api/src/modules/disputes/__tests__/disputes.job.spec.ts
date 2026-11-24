import { describe, expect, it, vi } from 'vitest';

import type { Shipment } from '@/core/database/schema/index.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { DisputeRetrievalService } from '@/modules/disputes/dispute-retrieval.service.js';
import { DisputesJob, autoDecisionFor } from '@/modules/disputes/disputes.job.js';
import type { DisputeCaseRow, DisputesRepository } from '@/modules/disputes/disputes.repository.js';
import type { DisputesService } from '@/modules/disputes/disputes.service.js';
import type { RtoAssessmentsService } from '@/modules/disputes/rto-assessments.service.js';
import type { RefundService } from '@/modules/payments/index.js';

/**
 * The Q51 sweep without a database: which cases it refunds as `SYSTEM_CRON`,
 * which it leaves alone, and the RTO rows it opens with mock-carrier calls.
 */
const NOW = new Date('2026-11-06T05:00:00.000Z');

function dueRow(overrides: Partial<DisputeCaseRow> = {}): DisputeCaseRow {
  return {
    id: 'dispute-1',
    disputeCode: 'DSP-SO-1-1234',
    status: 'PENDING',
    reasonCode: 'QUALITY_ISSUE',
    claimedAmountMinor: 90_000,
    approvedAmountMinor: null,
    isFastTrack: true,
    isNearExpiryException: false,
    autoResolveAt: new Date('2026-11-06T04:59:00.000Z'),
    description: null,
    createdAt: new Date('2026-11-06T02:59:00.000Z'),
    decidedAt: null,
    decidedByActor: null,
    decisionNote: null,
    refundId: 'refund-1',
    refundCode: 'RFD-1',
    refundStatus: 'PROCESSING',
    refundDestinationType: 'BANK_ACCOUNT',
    refundIsReturnRequired: false,
    subOrderId: 'sub-1',
    subOrderCode: 'SO-1',
    subOrderStatus: 'DISPUTED',
    escrowStatus: 'FROZEN',
    orderCode: 'ORD-1',
    customerId: 'customer-1',
    customerName: 'A',
    vendorId: 'vendor-1',
    vendorName: 'HTX',
    returnShipmentId: null,
    returnTrackingCode: null,
    returnShippingStatus: null,
    returnDeliveredAt: null,
    returnReceivedAt: null,
    decideByAt: null,
    retrievalPickByAt: null,
    vendorReviewByAt: null,
    ...overrides,
  };
}

function build(repoOverrides: Record<string, unknown> = {}) {
  const repo = {
    openMissingDisputes: vi.fn().mockResolvedValue(0),
    findRtoCandidates: vi.fn().mockResolvedValue([]),
    insertRtoAssessment: vi.fn().mockResolvedValue('rto-1'),
    insertCarrierCalls: vi.fn().mockResolvedValue(undefined),
    findDueAutoResolve: vi.fn().mockResolvedValue(['dispute-1']),
    findDueRtoVerdicts: vi.fn().mockResolvedValue([]),
    findRetrievalsToSweep: vi.fn().mockResolvedValue([]),
    findDueDecisions: vi.fn().mockResolvedValue([]),
    lockDispute: vi.fn().mockResolvedValue(true),
    findCaseById: vi.fn().mockResolvedValue(dueRow()),
    updateDecision: vi.fn().mockResolvedValue(undefined),
    insertAudit: vi.fn().mockResolvedValue(undefined),
    ...repoOverrides,
  };
  const tx = { marker: 'tx' };
  const reasons: string[] = [];
  const txManager = {
    runAsAdmin: vi.fn(async (reason: string, fn: (value: unknown) => Promise<unknown>) => {
      reasons.push(reason);
      return fn(tx);
    }),
  };
  const refunds = { resolveDisputeInTx: vi.fn().mockResolvedValue({}) };
  const rto = { applyVerdict: vi.fn().mockResolvedValue(undefined) };
  const retrievals = { sweep: vi.fn().mockResolvedValue(true) };
  const desk = {
    applyDecision: vi.fn().mockResolvedValue({
      status: 'APPROVED_NO_RETURN',
      returnShipmentId: null,
      retrievalPickByAt: null,
    }),
  };
  const job = new DisputesJob(
    repo as unknown as DisputesRepository,
    txManager as unknown as TransactionManager,
    refunds as unknown as RefundService,
    rto as unknown as RtoAssessmentsService,
    retrievals as unknown as DisputeRetrievalService,
    desk as unknown as DisputesService,
  );
  return { job, repo, refunds, rto, retrievals, desk, tx, reasons };
}

describe('DisputesJob', () => {
  it('refunds a due fast-track case as SYSTEM_CRON, without a return', async () => {
    const { job, repo, refunds, tx, reasons } = build();
    const result = await job.sweep(NOW);

    expect(result.autoResolved).toBe(1);
    expect(repo.lockDispute).toHaveBeenCalledWith('dispute-1', tx, true);
    expect(refunds.resolveDisputeInTx).toHaveBeenCalledWith(
      tx,
      'refund-1',
      expect.objectContaining({ approved: true, returnGoods: false }),
    );
    expect(repo.updateDecision).toHaveBeenCalledWith(
      'dispute-1',
      expect.objectContaining({
        status: 'APPROVED_NO_RETURN',
        approvedAmountMinor: 90_000,
        decidedByActor: 'SYSTEM_CRON',
        decidedByUserId: null,
      }),
      tx,
    );
    expect(repo.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: null, action: 'DISPUTE_DECIDED' }),
      tx,
    );
    expect(new Set(reasons)).toEqual(new Set(['dispute-desk:job:SYSTEM_CRON']));
  });

  it('leaves a case an officer holds, a decided one, and one not yet due', async () => {
    for (const overrides of [
      { lockDispute: vi.fn().mockResolvedValue(false) },
      { findCaseById: vi.fn().mockResolvedValue(dueRow({ status: 'REJECTED' })) },
      {
        findCaseById: vi
          .fn()
          .mockResolvedValue(dueRow({ autoResolveAt: new Date('2026-11-06T05:10:00.000Z') })),
      },
      { findCaseById: vi.fn().mockResolvedValue(dueRow({ refundStatus: 'SUCCEEDED' })) },
    ]) {
      const { job, refunds, repo } = build(overrides);
      const result = await job.sweep(NOW);
      expect(result.autoResolved).toBe(0);
      expect(refunds.resolveDisputeInTx).not.toHaveBeenCalled();
      expect(repo.updateDecision).not.toHaveBeenCalled();
    }
  });

  it('keeps sweeping when one case fails', async () => {
    const { job } = build({
      findDueAutoResolve: vi.fn().mockResolvedValue(['dispute-1', 'dispute-2']),
      updateDecision: vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined),
    });
    const result = await job.sweep(NOW);
    expect(result.autoResolved).toBe(1);
  });

  it('opens an RTO assessment with one mock-carrier call per failed attempt (Q53)', async () => {
    const shipment = {
      id: 'ship-1',
      subOrderId: 'sub-1',
      vendorId: 'vendor-1',
      carrierCode: 'VNPOST',
      shippingFeeMinor: 35_000,
      returnedAt: new Date('2026-11-06T02:00:00.000Z'),
      deliveryAttempts: [
        { attemptNo: 1, occurredAt: '2026-11-04T02:00:00.000Z', reason: 'Không nghe máy' },
        { attemptNo: 2, occurredAt: '2026-11-05T02:00:00.000Z', reason: 'Khách từ chối nhận' },
      ],
    } as unknown as Shipment;
    const { job, repo, tx } = build({
      findRtoCandidates: vi.fn().mockResolvedValue([shipment]),
      findDueAutoResolve: vi.fn().mockResolvedValue([]),
    });

    const result = await job.sweep(NOW);

    expect(result.rtoOpened).toBe(1);
    expect(repo.insertRtoAssessment).toHaveBeenCalledWith(
      shipment,
      {
        deliveryAttempts: 2,
        outboundFeeMinor: 35_000,
        // DR-0057 A5: the return leg is half the outbound fee.
        returnFeeMinor: 17_500,
        // DR-0057 A4: three days from the parcel's return.
        decideByAt: new Date('2026-11-09T02:00:00.000Z'),
      },
      tx,
    );
    expect(repo.insertCarrierCalls).toHaveBeenCalledWith(
      [
        expect.objectContaining({ outcome: 'NO_ANSWER', rtoAssessmentId: 'rto-1' }),
        expect.objectContaining({ outcome: 'CUSTOMER_REFUSED', carrierCode: 'VNPOST' }),
      ],
      tx,
    );
  });

  it('rules customer fault on an RTO past its three days (DR-0057 A4)', async () => {
    const row = { id: 'rto-1', status: 'PENDING', shippingStatus: 'RETURNED', decideByAt: null };
    const { job, rto, tx } = build({
      findDueAutoResolve: vi.fn().mockResolvedValue([]),
      findDueRtoVerdicts: vi.fn().mockResolvedValue(['rto-1']),
      findRtoById: vi.fn().mockResolvedValue(row),
    });

    const result = await job.sweep(NOW);

    expect(result.rtoAutoRuled).toBe(1);
    expect(rto.applyVerdict).toHaveBeenCalledWith(
      tx,
      row,
      'CUSTOMER_FAULT',
      { kind: 'SYSTEM_CRON' },
      expect.stringContaining('DR-0057 A4'),
    );
  });

  it('skips an RTO an officer ruled since the sweep read it', async () => {
    const { job, rto } = build({
      findDueAutoResolve: vi.fn().mockResolvedValue([]),
      findDueRtoVerdicts: vi.fn().mockResolvedValue(['rto-1']),
      findRtoById: vi.fn().mockResolvedValue({ id: 'rto-1', status: 'CARRIER_FAULT' }),
    });
    const result = await job.sweep(NOW);
    expect(result.rtoAutoRuled).toBe(0);
    expect(rto.applyVerdict).not.toHaveBeenCalled();
  });

  it('approves a case left undecided for seven days (DR-0057 B7)', async () => {
    const overdue = dueRow({
      isFastTrack: false,
      autoResolveAt: null,
      decideByAt: new Date(NOW.getTime() - 1),
    });
    const { job, desk, repo, tx } = build({
      findDueAutoResolve: vi.fn().mockResolvedValue([]),
      findDueDecisions: vi.fn().mockResolvedValue([overdue.id]),
      findCaseById: vi.fn().mockResolvedValue(overdue),
    });

    const result = await job.sweep(NOW);

    expect(result.autoDecided).toBe(1);
    expect(desk.applyDecision).toHaveBeenCalledWith(
      tx,
      overdue,
      autoDecisionFor(overdue),
      expect.stringContaining('7 ngày'),
      NOW,
    );
    expect(repo.updateDecision).toHaveBeenCalledWith(
      overdue.id,
      expect.objectContaining({ decidedByActor: 'SYSTEM_CRON', decidedByUserId: null }),
      tx,
    );
  });
});

describe('autoDecisionFor (spec 7.1)', () => {
  it('lets a small claim keep the goods and fetches a large one', () => {
    expect(autoDecisionFor({ claimedAmountMinor: 150_000, returnReceivedAt: null })).toBe(
      'APPROVE_CUSTOMER_DISPOSES',
    );
    expect(autoDecisionFor({ claimedAmountMinor: 150_001, returnReceivedAt: null })).toBe(
      'APPROVE_WITH_RETURN',
    );
  });

  it('settles a case whose goods are already back', () => {
    expect(autoDecisionFor({ claimedAmountMinor: 50_000, returnReceivedAt: new Date() })).toBe(
      'APPROVE_WITH_RETURN',
    );
  });
});
