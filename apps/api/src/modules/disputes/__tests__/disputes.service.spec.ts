import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import type { Shipment } from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  assessmentFor,
  callsFromAttempts,
  evidenceFor,
  outcomeFromReason,
  startOfVietnamDay,
  toRtoView,
} from '@/modules/disputes/disputes.mappers.js';
import {
  DisputesRepository,
  type DisputeCaseRow,
  type DisputeSummaryRow,
  type RtoAssessmentRow,
} from '@/modules/disputes/disputes.repository.js';
import { DisputesService, assertDecidable } from '@/modules/disputes/disputes.service.js';
import {
  DisputeDecisionSchema,
  QueryDisputeCasesSchema,
  RtoAssessmentDecisionSchema,
} from '@/modules/disputes/dto/index.js';
import {
  DisputeCaseNotFoundError,
  DisputeCaseNotOpenError,
  DisputeRefundMissingError,
  DisputeApprovedAmountTooHighError,
  DisputeReturnShipmentMissingError,
} from '@/modules/disputes/errors/disputes.errors.js';
import { FinancialLedgerService, RefundService } from '@/modules/payments/index.js';

/**
 * No database: the repository and `RefundService` are mocks, so these tests
 * prove the rules the service owns — which status each button writes, that
 * the refund, return waybill, dispute row and audit row go through one
 * transaction, the evaluator box, and the pure mappers. The SQL is covered by
 * `disputes.integration.spec.ts` (run in the merge phase).
 */
const OFFICER: AuthContext = {
  id: '7b7b0a5e-9f6e-4f10-9a1a-1f1a1c0d2e33',
  jti: 'jti-1',
  email: 'dispute@example.test',
  role: 'PLATFORM_ADMIN',
  platformDesk: 'DISPUTE',
};

function caseRow(overrides: Partial<DisputeCaseRow> = {}): DisputeCaseRow {
  return {
    id: '0d5d4a9e-1c1a-4e2a-9f7a-6b1f3c9d2a10',
    disputeCode: 'DSP-SO-1-1234',
    status: 'PENDING',
    reasonCode: 'QUALITY_ISSUE',
    claimedAmountMinor: 120_000,
    approvedAmountMinor: null,
    isFastTrack: true,
    isNearExpiryException: false,
    autoResolveAt: new Date('2026-11-05T05:00:00.000Z'),
    description: 'Hộp mận bị bục',
    createdAt: new Date('2026-11-05T03:00:00.000Z'),
    decidedAt: null,
    decidedByActor: null,
    decisionNote: null,
    refundId: 'refund-1',
    refundCode: 'RFD-SO-1-1234',
    refundStatus: 'PROCESSING',
    refundDestinationType: 'BANK_ACCOUNT',
    refundIsReturnRequired: false,
    subOrderId: 'sub-1',
    subOrderCode: 'SO-1',
    subOrderStatus: 'DISPUTED',
    escrowStatus: 'FROZEN',
    orderCode: 'ORD-1',
    customerId: 'customer-1',
    customerName: 'Nguyễn Văn A',
    vendorId: 'vendor-1',
    vendorName: 'HTX Mộc Châu',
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

function summaryRow(overrides: Partial<DisputeSummaryRow> = {}): DisputeSummaryRow {
  return {
    openCases: 0,
    openCasesAtDayStart: 0,
    smallClaimsOpen: 0,
    autoResolvePending: 0,
    nextAutoResolveAt: null,
    overdueRetrievals: 0,
    frozenAmountMinor: 0,
    frozenSubOrderCount: 0,
    pendingRto: 0,
    pendingRtoAtDayStart: 0,
    ...overrides,
  };
}

const FORWARD = {
  id: 'ship-1',
  subOrderId: 'sub-1',
  orderId: 'order-1',
  vendorId: 'vendor-1',
  carrierCode: 'VNPOST',
  trackingCode: 'VNPOST-8812A',
} as unknown as Shipment;

async function build(repoOverrides: Record<string, unknown> = {}) {
  const after = caseRow({ status: 'APPROVED_NO_RETURN', decidedAt: new Date() });
  const repo = {
    findCasePage: vi.fn().mockResolvedValue({ rows: [caseRow()], total: 1 }),
    findCaseById: vi.fn().mockResolvedValueOnce(caseRow()).mockResolvedValue(after),
    lockDispute: vi.fn().mockResolvedValue(true),
    findDisputeEvidence: vi.fn().mockResolvedValue([]),
    findTicketEvidence: vi.fn().mockResolvedValue([]),
    countFastRefundsByBuyer: vi.fn().mockResolvedValue({
      counts: new Map([['customer-1', 2]]),
      counted: new Set([caseRow().id]),
    }),
    findSummary: vi.fn().mockResolvedValue(summaryRow()),
    findForwardShipment: vi.fn().mockResolvedValue(FORWARD),
    insertReturnShipment: vi.fn().mockResolvedValue({ ...FORWARD, id: 'return-1' }),
    updateDecision: vi.fn().mockResolvedValue(undefined),
    insertAudit: vi.fn().mockResolvedValue(undefined),
    findShipmentById: vi.fn().mockResolvedValue(null),
    ...repoOverrides,
  };
  const reasons: string[] = [];
  const tx = { marker: 'tx' };
  const runAsAdmin = vi
    .fn()
    .mockImplementation(async (reason: string, fn: (value: unknown) => Promise<unknown>) => {
      reasons.push(reason);
      return fn(tx);
    });
  const refunds = {
    resolveDisputeInTx: vi.fn().mockResolvedValue({}),
    markReturnRequiredInTx: vi.fn().mockResolvedValue(undefined),
  };
  const ledger = { appendVendorEntry: vi.fn().mockResolvedValue({}) };

  const moduleRef = await Test.createTestingModule({
    providers: [
      DisputesService,
      { provide: DisputesRepository, useValue: repo },
      { provide: TransactionManager, useValue: { runAsAdmin } },
      { provide: RefundService, useValue: refunds },
      { provide: FinancialLedgerService, useValue: ledger },
    ],
  }).compile();

  return { service: moduleRef.get(DisputesService), repo, refunds, reasons, tx };
}

describe('startOfVietnamDay', () => {
  it('returns 17:00 UTC of the previous UTC day when Vietnam is already past midnight', () => {
    expect(startOfVietnamDay(new Date('2026-11-05T18:30:00.000Z')).toISOString()).toBe(
      '2026-11-05T17:00:00.000Z',
    );
  });

  it('keeps the same Vietnam day late in the evening', () => {
    expect(startOfVietnamDay(new Date('2026-11-06T16:59:00.000Z')).toISOString()).toBe(
      '2026-11-05T17:00:00.000Z',
    );
  });
});

describe('assertDecidable', () => {
  it('passes a pending case with an open refund', () => {
    expect(() => {
      assertDecidable(caseRow());
    }).not.toThrow();
  });

  it('rejects a decided case', () => {
    expect(() => {
      assertDecidable(caseRow({ status: 'REJECTED' }));
    }).toThrow(DisputeCaseNotOpenError);
  });

  it('rejects a case whose refund is gone or closed', () => {
    expect(() => {
      assertDecidable(caseRow({ refundId: null, refundStatus: null }));
    }).toThrow(DisputeRefundMissingError);
    expect(() => {
      assertDecidable(caseRow({ refundStatus: 'SUCCEEDED' }));
    }).toThrow(DisputeRefundMissingError);
  });
});

describe('assessmentFor (Đánh giá hệ thống)', () => {
  it('reports the 150k ceiling inclusively and the quota used', () => {
    const box = assessmentFor(caseRow({ claimedAmountMinor: 150_000 }), 1);
    expect(box.isSmallClaim).toBe(true);
    expect(box.quotaUsed).toBe(1);
    expect(box.quotaLimit).toBe(2);
    expect(box.quotaWindowMonths).toBe(12);
    expect(box.isQuotaExceeded).toBe(false);
  });

  it('flags the quota once two fast refunds are used', () => {
    expect(assessmentFor(caseRow(), 2).isQuotaExceeded).toBe(true);
    expect(assessmentFor(caseRow({ claimedAmountMinor: 150_001 }), 0).isSmallClaim).toBe(false);
  });
});

describe('evidenceFor', () => {
  it('lists filed evidence with its kind, then matching ticket media of the same customer', () => {
    const row = caseRow();
    const evidence = evidenceFor(
      row,
      [
        { disputeId: row.id, kind: 'EXPIRY_LABEL', externalUrl: 'https://cdn.test/label.jpg' },
        { disputeId: row.id, kind: 'PRODUCT_PHOTO', externalUrl: null },
        { disputeId: 'other', kind: 'OTHER', externalUrl: 'https://cdn.test/x.jpg' },
      ],
      [
        {
          customerUserId: 'customer-1',
          orderRef: 'SO-1',
          media: [{ type: 'VIDEO', url: 'https://cdn.test/open.mp4' }],
        },
        {
          customerUserId: 'someone-else',
          orderRef: 'SO-1',
          media: [{ type: 'IMAGE', url: 'https://cdn.test/leak.jpg' }],
        },
      ],
    );
    expect(evidence).toEqual([
      { type: 'IMAGE', url: 'https://cdn.test/label.jpg', kind: 'EXPIRY_LABEL', source: 'DISPUTE' },
      { type: 'VIDEO', url: 'https://cdn.test/open.mp4', kind: null, source: 'TICKET' },
    ]);
  });
});

describe('outcomeFromReason / callsFromAttempts (Q53)', () => {
  it('maps the mock carrier free text onto call outcomes', () => {
    expect(outcomeFromReason('Khách từ chối nhận hàng')).toBe('CUSTOMER_REFUSED');
    expect(outcomeFromReason('Sai địa chỉ')).toBe('WRONG_ADDRESS');
    expect(outcomeFromReason('Máy bận / Không nghe máy')).toBe('NO_ANSWER');
    expect(outcomeFromReason('Thuê bao không liên lạc được')).toBe('UNREACHABLE');
    expect(outcomeFromReason('Giao hàng không thành công')).toBe('OTHER');
  });

  it('drops attempts with an unreadable date', () => {
    const calls = callsFromAttempts([
      { attemptNo: 1, occurredAt: '2026-11-05T02:00:00.000Z', reason: 'Không nghe máy' },
      { attemptNo: 2, occurredAt: 'not a date', reason: 'x' },
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.outcome).toBe('NO_ANSWER');
  });
});

describe('toRtoView', () => {
  it('sums the two legs and keeps only this customer reports and this assessment calls', () => {
    const row = {
      id: 'rto-1',
      status: 'PENDING',
      deliveryAttempts: 3,
      outboundFeeMinor: 35_000,
      returnFeeMinor: 30_000,
      customerChargeMinor: null,
      carrierCompensationMinor: null,
      note: null,
      assessedAt: null,
      decideByAt: null,
      createdAt: new Date('2026-11-05T03:00:00.000Z'),
      shipmentId: 'ship-1',
      trackingCode: 'VNPOST-8812A',
      carrierCode: 'VNPOST',
      shippingStatus: 'RETURNED',
      shipmentAttempts: [
        { attemptNo: 1, occurredAt: '2026-11-04T02:00:00.000Z', reason: 'Không nghe máy' },
        { attemptNo: 2, occurredAt: '2026-11-04T09:00:00.000Z', reason: 'Khách từ chối nhận' },
      ],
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
    } satisfies RtoAssessmentRow;

    const view = toRtoView(
      row,
      [
        {
          id: 'call-1',
          rtoAssessmentId: 'rto-1',
          calledAt: new Date('2026-11-04T02:00:00.000Z'),
          outcome: 'NO_ANSWER',
          durationSeconds: 0,
          note: 'Không nghe máy',
          source: 'MOCK_CARRIER',
        },
        {
          id: 'call-2',
          rtoAssessmentId: 'rto-2',
          calledAt: new Date('2026-11-04T02:00:00.000Z'),
          outcome: 'ANSWERED',
          durationSeconds: 12,
          note: null,
          source: 'MOCK_CARRIER',
        },
      ],
      [
        {
          customerUserId: 'customer-1',
          orderRef: 'ORD-1',
          body: 'Tôi ở nhà',
          createdAt: new Date(),
        },
        { customerUserId: 'someone', orderRef: 'ORD-1', body: 'leak', createdAt: new Date() },
      ],
    );

    expect(view.disputedFeeMinor).toBe(65_000);
    expect(view.isCod).toBe(false);
    expect(toRtoView({ ...row, paymentMethod: 'COD' }, [], []).isCod).toBe(true);
    expect(view.declaredReason).toBe('Khách từ chối nhận');
    expect(view.calls.map((call) => call.id)).toEqual(['call-1']);
    expect(view.customerReports.map((report) => report.body)).toEqual(['Tôi ở nhà']);
  });
});

describe('DTOs', () => {
  it('requires a reason of five characters to reject', () => {
    expect(DisputeDecisionSchema.safeParse({ decision: 'REJECT' }).success).toBe(false);
    expect(
      DisputeDecisionSchema.safeParse({ decision: 'REJECT', notes: 'Ảnh mờ quá' }).success,
    ).toBe(true);
    expect(DisputeDecisionSchema.safeParse({ decision: 'APPROVE_WITH_RETURN' }).success).toBe(true);
  });

  it('defaults the case list to the pending queue', () => {
    expect(QueryDisputeCasesSchema.parse({}).status).toBe('PENDING');
    expect(QueryDisputeCasesSchema.safeParse({ status: 'NOPE' }).success).toBe(false);
  });

  it('takes only the two RTO verdicts', () => {
    expect(RtoAssessmentDecisionSchema.safeParse({ verdict: 'CLOSED' }).success).toBe(false);
    expect(RtoAssessmentDecisionSchema.safeParse({ verdict: 'CARRIER_FAULT' }).success).toBe(true);
  });
});

describe('DisputesService', () => {
  it('builds the summary with the auto-refund and overdue retrieval rows', async () => {
    const { service, reasons } = await build({
      findSummary: vi.fn().mockResolvedValue(
        summaryRow({
          openCases: 5,
          openCasesAtDayStart: 3,
          autoResolvePending: 2,
          nextAutoResolveAt: new Date('2026-11-06T05:00:00.000Z'),
          overdueRetrievals: 1,
        }),
      ),
    });
    const summary = await service.getSummary(OFFICER, new Date('2026-11-06T03:00:00.000Z'));
    expect(summary.openCases).toEqual({ current: 5, yesterday: 3 });
    expect(summary.autoResolve).toEqual({ pending: 2, nextAt: '2026-11-06T05:00:00.000Z' });
    expect(summary.overdueRetrievals).toBe(1);
    expect(summary.smallClaimThresholdMinor).toBe(150_000);
    expect(reasons).toEqual([`dispute-desk:summary:${OFFICER.id}`]);
  });

  it('lists cases with the quota used by the customer, the case itself excluded', async () => {
    const { service, repo } = await build();
    const page = await service.listCases({ status: 'PENDING', page: 1, limit: 20 }, OFFICER);
    expect(repo.findCasePage).toHaveBeenCalledWith(
      { q: undefined, status: 'PENDING', page: 1, limit: 20 },
      expect.anything(),
    );
    expect(page.items[0]?.assessment.quotaUsed).toBe(1);
    expect(page.meta).toEqual({ page: 1, limit: 20, total: 1, totalPages: 1 });
  });

  it('reads one case with its assessment, and 404s an unknown one', async () => {
    const { service } = await build();
    const view = await service.getCase(caseRow().id, OFFICER);
    expect(view).toMatchObject({
      id: caseRow().id,
      status: 'PENDING',
      customerNote: 'Hộp mận bị bục',
    });
    expect(view.assessment.quotaLimit).toBe(2);

    const missing = await build({ findCaseById: vi.fn().mockResolvedValue(null) });
    await expect(missing.service.getCase('nope', OFFICER)).rejects.toThrow(
      DisputeCaseNotFoundError,
    );
  });

  it('approves without return in one transaction: refund, dispute row, audit', async () => {
    const { service, repo, refunds, tx, reasons } = await build();
    const view = await service.decide(
      caseRow().id,
      { decision: 'APPROVE_CUSTOMER_DISPOSES' },
      OFFICER,
    );

    expect(reasons).toEqual([`dispute-desk:decide:${OFFICER.id}`]);
    expect(repo.lockDispute).toHaveBeenCalledWith(caseRow().id, tx);
    expect(refunds.resolveDisputeInTx).toHaveBeenCalledWith(tx, 'refund-1', {
      approved: true,
      returnGoods: false,
    });
    expect(repo.insertReturnShipment).not.toHaveBeenCalled();
    expect(repo.updateDecision).toHaveBeenCalledWith(
      caseRow().id,
      expect.objectContaining({
        status: 'APPROVED_NO_RETURN',
        approvedAmountMinor: 120_000,
        decidedByActor: 'USER',
        decidedByUserId: OFFICER.id,
        returnShipmentId: null,
      }),
      tx,
    );
    expect(repo.insertAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: OFFICER.id,
        action: 'DISPUTE_DECIDED',
        resourceType: 'Dispute',
      }),
      tx,
    );
    expect(view.status).toBe('APPROVED_NO_RETURN');
  });

  it('approves with return: creates the return waybill and moves to RETRIEVING', async () => {
    const { service, repo, refunds, tx } = await build();
    await service.decide(caseRow().id, { decision: 'APPROVE_WITH_RETURN' }, OFFICER);

    expect(repo.insertReturnShipment).toHaveBeenCalledWith(
      FORWARD,
      expect.stringMatching(/^TH-VNPOST-8812A-\d{4}$/),
      tx,
    );
    // DR-0057 B2: the refund waits for the goods; only the return flag moves now.
    expect(refunds.resolveDisputeInTx).not.toHaveBeenCalled();
    expect(refunds.markReturnRequiredInTx).toHaveBeenCalledWith(tx, 'refund-1');
    expect(repo.updateDecision).toHaveBeenCalledWith(
      caseRow().id,
      expect.objectContaining({
        status: 'RETRIEVING',
        returnShipmentId: 'return-1',
        retrievalPickByAt: expect.any(Date),
      }),
      tx,
    );
  });

  it('approves a case the vendor sent back as not matching without a second waybill (B4)', async () => {
    const { service, repo, refunds, tx } = await build({
      findCaseById: vi.fn().mockResolvedValue(
        caseRow({
          returnShipmentId: 'return-1',
          returnReceivedAt: new Date('2026-11-20T00:00:00.000Z'),
        }),
      ),
    });
    await service.decide(caseRow().id, { decision: 'APPROVE_WITH_RETURN' }, OFFICER);

    expect(repo.insertReturnShipment).not.toHaveBeenCalled();
    expect(refunds.resolveDisputeInTx).toHaveBeenCalledWith(tx, 'refund-1', {
      approved: true,
      returnGoods: true,
    });
    expect(repo.updateDecision).toHaveBeenCalledWith(
      caseRow().id,
      expect.objectContaining({ status: 'APPROVED_WITH_RETURN', returnShipmentId: 'return-1' }),
      tx,
    );
  });

  it('refuses a return when the sub-order has no forward shipment', async () => {
    const { service, refunds } = await build({
      findForwardShipment: vi.fn().mockResolvedValue(null),
    });
    await expect(
      service.decide(caseRow().id, { decision: 'APPROVE_WITH_RETURN' }, OFFICER),
    ).rejects.toBeInstanceOf(DisputeReturnShipmentMissingError);
    expect(refunds.resolveDisputeInTx).not.toHaveBeenCalled();
  });

  it('approves part of the claim and keeps the rest for the shop (B8)', async () => {
    const { service, repo, refunds, tx } = await build();
    await service.decide(
      caseRow().id,
      { decision: 'APPROVE_CUSTOMER_DISPOSES', approvedAmountMinor: 50_000 },
      OFFICER,
    );
    expect(refunds.resolveDisputeInTx).toHaveBeenCalledWith(tx, 'refund-1', {
      approved: true,
      returnGoods: false,
      amountMinor: 50_000,
    });
    expect(repo.updateDecision).toHaveBeenCalledWith(
      caseRow().id,
      expect.objectContaining({ status: 'APPROVED_NO_RETURN', approvedAmountMinor: 50_000 }),
      tx,
    );
  });

  it('refuses to approve more than claimed', async () => {
    const { service, refunds } = await build();
    await expect(
      service.decide(
        caseRow().id,
        {
          decision: 'APPROVE_CUSTOMER_DISPOSES',
          approvedAmountMinor: caseRow().claimedAmountMinor + 1,
        },
        OFFICER,
      ),
    ).rejects.toBeInstanceOf(DisputeApprovedAmountTooHighError);
    expect(refunds.resolveDisputeInTx).not.toHaveBeenCalled();
  });

  it('rejects with the note and no approved amount', async () => {
    const { service, repo, refunds, tx } = await build();
    await service.decide(
      caseRow().id,
      { decision: 'REJECT', notes: 'Ảnh không cho thấy lỗi' },
      OFFICER,
    );

    expect(refunds.resolveDisputeInTx).toHaveBeenCalledWith(tx, 'refund-1', {
      approved: false,
      returnGoods: false,
      notes: 'Ảnh không cho thấy lỗi',
    });
    expect(repo.updateDecision).toHaveBeenCalledWith(
      caseRow().id,
      expect.objectContaining({
        status: 'REJECTED',
        approvedAmountMinor: null,
        decisionNote: 'Ảnh không cho thấy lỗi',
      }),
      tx,
    );
  });

  it('404s an unknown case and 409s a decided one without moving money', async () => {
    const missing = await build({ lockDispute: vi.fn().mockResolvedValue(false) });
    await expect(
      missing.service.decide('x', { decision: 'APPROVE_CUSTOMER_DISPOSES' }, OFFICER),
    ).rejects.toBeInstanceOf(DisputeCaseNotFoundError);

    const decided = await build({
      findCaseById: vi.fn().mockResolvedValue(caseRow({ status: 'RETRIEVING' })),
    });
    await expect(
      decided.service.decide(caseRow().id, { decision: 'APPROVE_CUSTOMER_DISPOSES' }, OFFICER),
    ).rejects.toBeInstanceOf(DisputeCaseNotOpenError);
    expect(decided.refunds.resolveDisputeInTx).not.toHaveBeenCalled();
    expect(decided.repo.insertAudit).not.toHaveBeenCalled();
  });
});
