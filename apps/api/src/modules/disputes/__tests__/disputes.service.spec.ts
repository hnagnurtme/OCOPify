import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  DisputesRepository,
  type DisputeCaseRow,
  type DisputeSummaryRow,
  type TicketEvidenceRow,
} from '@/modules/disputes/disputes.repository.js';
import {
  DisputesService,
  assertDecidable,
  evidenceFor,
  startOfVietnamDay,
  toDisputeCase,
} from '@/modules/disputes/disputes.service.js';
import { DisputeDecisionSchema, QueryDisputeCasesSchema } from '@/modules/disputes/dto/index.js';
import {
  DisputeCaseNotFoundError,
  DisputeCaseNotOpenError,
  DisputeDecisionMismatchError,
} from '@/modules/disputes/errors/disputes.errors.js';
import { RefundService } from '@/modules/payments/index.js';

/**
 * No database: the repository and `RefundService` are mocks, so these tests
 * prove the rules the service owns — which button fits which case, the
 * Vietnam day boundary, evidence matching, and that the audit row follows the
 * decision. The SQL is covered by `disputes.integration.spec.ts`.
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
    refundCode: 'RFD-SO-1-1234',
    reason: 'QUALITY_DISPUTE',
    status: 'PROCESSING',
    amountMinor: 120_000,
    isReturnRequired: false,
    refundDestinationType: 'BANK_ACCOUNT',
    notes: 'Hộp mận bị bục',
    createdAt: new Date('2026-11-05T03:00:00.000Z'),
    processedAt: null,
    orderId: 'order-1',
    orderCode: 'ORD-1',
    subOrderId: 'sub-1',
    subOrderCode: 'SO-1',
    subOrderStatus: 'DISPUTED',
    escrowStatus: 'FROZEN',
    customerId: 'customer-1',
    customerName: 'Nguyễn Văn A',
    vendorId: 'vendor-1',
    vendorName: 'HTX Mộc Châu',
    ...overrides,
  };
}

function summaryRow(overrides: Partial<DisputeSummaryRow> = {}): DisputeSummaryRow {
  return {
    openCases: 0,
    openCasesAtDayStart: 0,
    smallClaimsOpen: 0,
    frozenAmountMinor: 0,
    frozenSubOrderCount: 0,
    pendingRto: 0,
    pendingRtoAtDayStart: 0,
    ...overrides,
  };
}

async function build(repoOverrides: Record<string, unknown> = {}) {
  const repo = {
    findOpenCasePage: vi.fn().mockResolvedValue({ rows: [caseRow()], total: 1 }),
    findCaseById: vi.fn().mockResolvedValue(caseRow()),
    findTicketEvidence: vi.fn<() => Promise<TicketEvidenceRow[]>>().mockResolvedValue([]),
    findSummary: vi.fn().mockResolvedValue(summaryRow()),
    insertDecisionAudit: vi.fn().mockResolvedValue(undefined),
    ...repoOverrides,
  };
  const reasons: string[] = [];
  const runAsAdmin = vi
    .fn()
    .mockImplementation(async (reason: string, fn: (tx: unknown) => Promise<unknown>) => {
      reasons.push(reason);
      return fn({});
    });
  const refunds = { resolveDispute: vi.fn().mockResolvedValue({}) };

  const moduleRef = await Test.createTestingModule({
    providers: [
      DisputesService,
      { provide: DisputesRepository, useValue: repo },
      { provide: TransactionManager, useValue: { runAsAdmin } },
      { provide: RefundService, useValue: refunds },
    ],
  }).compile();

  return { service: moduleRef.get(DisputesService), repo, refunds, reasons };
}

describe('startOfVietnamDay', () => {
  it('returns 17:00 UTC of the previous UTC day when Vietnam is already past midnight', () => {
    // 2026-11-06T01:30+07:00
    expect(startOfVietnamDay(new Date('2026-11-05T18:30:00.000Z')).toISOString()).toBe(
      '2026-11-05T17:00:00.000Z',
    );
  });

  it('keeps the same Vietnam day late in the evening', () => {
    // 2026-11-06T23:59+07:00
    expect(startOfVietnamDay(new Date('2026-11-06T16:59:00.000Z')).toISOString()).toBe(
      '2026-11-05T17:00:00.000Z',
    );
  });
});

describe('assertDecidable', () => {
  it('lets "khách tự huỷ" through only when no return was requested', () => {
    expect(() => {
      assertDecidable(caseRow({ isReturnRequired: false }), {
        decision: 'APPROVE_CUSTOMER_DISPOSES',
      });
    }).not.toThrow();
    expect(() => {
      assertDecidable(caseRow({ isReturnRequired: true }), {
        decision: 'APPROVE_CUSTOMER_DISPOSES',
      });
    }).toThrow(DisputeDecisionMismatchError);
  });

  it('lets "thu hồi" through only when a return was requested', () => {
    expect(() => {
      assertDecidable(caseRow({ isReturnRequired: true }), { decision: 'APPROVE_WITH_RETURN' });
    }).not.toThrow();
    expect(() => {
      assertDecidable(caseRow({ isReturnRequired: false }), { decision: 'APPROVE_WITH_RETURN' });
    }).toThrow(DisputeDecisionMismatchError);
  });

  it('allows a rejection whatever the return flag', () => {
    for (const isReturnRequired of [true, false]) {
      expect(() => {
        assertDecidable(caseRow({ isReturnRequired }), { decision: 'REJECT', notes: 'Ảnh mờ' });
      }).not.toThrow();
    }
  });

  it('refuses a case that is already decided or is not a dispute', () => {
    expect(() => {
      assertDecidable(caseRow({ status: 'SUCCEEDED' }), { decision: 'REJECT', notes: 'abcde' });
    }).toThrow(DisputeCaseNotOpenError);
    expect(() => {
      assertDecidable(caseRow({ status: 'FAILED' }), { decision: 'REJECT', notes: 'abcde' });
    }).toThrow(DisputeCaseNotOpenError);
    expect(() => {
      assertDecidable(caseRow({ reason: 'USER_CANCEL' as never }), {
        decision: 'APPROVE_CUSTOMER_DISPOSES',
      });
    }).toThrow(DisputeCaseNotOpenError);
  });

  it('accepts a PENDING case as open', () => {
    expect(() => {
      assertDecidable(caseRow({ status: 'PENDING' }), { decision: 'APPROVE_CUSTOMER_DISPOSES' });
    }).not.toThrow();
  });
});

describe('DisputeDecisionSchema', () => {
  it('requires a reason of at least five characters to reject', () => {
    expect(DisputeDecisionSchema.safeParse({ decision: 'REJECT' }).success).toBe(false);
    expect(DisputeDecisionSchema.safeParse({ decision: 'REJECT', notes: 'abc' }).success).toBe(
      false,
    );
    expect(
      DisputeDecisionSchema.safeParse({ decision: 'REJECT', notes: 'Ảnh không rõ lỗi' }).success,
    ).toBe(true);
  });

  it('takes an approval without notes and refuses unknown fields', () => {
    expect(DisputeDecisionSchema.safeParse({ decision: 'APPROVE_WITH_RETURN' }).success).toBe(true);
    expect(
      DisputeDecisionSchema.safeParse({ decision: 'APPROVE_WITH_RETURN', approved: true }).success,
    ).toBe(false);
  });
});

describe('QueryDisputeCasesSchema', () => {
  it('defaults paging and caps the page size', () => {
    expect(QueryDisputeCasesSchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(QueryDisputeCasesSchema.safeParse({ limit: '101' }).success).toBe(false);
  });
});

describe('evidenceFor', () => {
  const row = caseRow();

  it('keeps media of the same customer naming the sub-order or the order', () => {
    const tickets: TicketEvidenceRow[] = [
      { customerUserId: 'customer-1', orderRef: 'SO-1', media: [{ type: 'IMAGE', url: 'a' }] },
      { customerUserId: 'customer-1', orderRef: 'ORD-1', media: [{ type: 'VIDEO', url: 'b' }] },
      { customerUserId: 'someone-else', orderRef: 'SO-1', media: [{ type: 'IMAGE', url: 'c' }] },
      { customerUserId: 'customer-1', orderRef: 'SO-2', media: [{ type: 'IMAGE', url: 'd' }] },
    ];

    expect(evidenceFor(row, tickets)).toEqual([
      { type: 'IMAGE', url: 'a' },
      { type: 'VIDEO', url: 'b' },
    ]);
  });
});

describe('toDisputeCase', () => {
  it('marks the 150.000đ ceiling as a small claim, inclusive', () => {
    expect(toDisputeCase(caseRow({ amountMinor: 150_000 }), []).isSmallClaim).toBe(true);
    expect(toDisputeCase(caseRow({ amountMinor: 150_001 }), []).isSmallClaim).toBe(false);
  });

  it('drops the sub-order and vendor blocks when the refund has none', () => {
    const view = toDisputeCase(
      caseRow({
        subOrderId: null,
        subOrderCode: null,
        subOrderStatus: null,
        escrowStatus: null,
        vendorId: null,
        vendorName: null,
      }),
      [],
    );
    expect(view.subOrder).toBeNull();
    expect(view.vendor).toBeNull();
  });
});

describe('DisputesService', () => {
  it('builds the summary with the Vietnam day start as the comparison point', async () => {
    const { service, repo, reasons } = await build({
      findSummary: vi.fn().mockResolvedValue(
        summaryRow({
          openCases: 142,
          openCasesAtDayStart: 130,
          smallClaimsOpen: 5,
          frozenAmountMinor: 85_400_000,
          frozenSubOrderCount: 120,
          pendingRto: 28,
          pendingRtoAtDayStart: 33,
        }),
      ),
    });

    const summary = await service.getSummary(OFFICER, new Date('2026-11-06T03:00:00.000Z'));

    expect(repo.findSummary).toHaveBeenCalledWith(new Date('2026-11-05T17:00:00.000Z'), {});
    expect(summary).toEqual({
      currencyCode: 'VND',
      asOf: '2026-11-06T03:00:00.000Z',
      dayStartedAt: '2026-11-05T17:00:00.000Z',
      smallClaimThresholdMinor: 150_000,
      openCases: { current: 142, yesterday: 130 },
      frozenEscrow: { amountMinor: 85_400_000, subOrderCount: 120 },
      pendingRto: { current: 28, yesterday: 33 },
      smallClaimsOpen: 5,
    });
    expect(reasons).toEqual([`dispute-desk:summary:${OFFICER.id}`]);
  });

  it('lists a page with evidence looked up by sub-order and order code', async () => {
    const { service, repo } = await build();

    const page = await service.listCases({ page: 2, limit: 10, q: 'SO-1' }, OFFICER);

    expect(repo.findOpenCasePage).toHaveBeenCalledWith({ q: 'SO-1', page: 2, limit: 10 }, {});
    expect(repo.findTicketEvidence).toHaveBeenCalledWith(['ORD-1', 'SO-1'], {});
    expect(page.meta).toEqual({ page: 2, limit: 10, total: 1, totalPages: 1 });
    expect(page.items[0]?.subOrder?.code).toBe('SO-1');
  });

  it('maps an approval onto approved=true and writes the audit row after it', async () => {
    const after = caseRow({ status: 'SUCCEEDED', escrowStatus: 'REFUNDED' });
    const findCaseById = vi.fn().mockResolvedValueOnce(caseRow()).mockResolvedValueOnce(after);
    const { service, refunds, repo } = await build({ findCaseById });

    const result = await service.decide(
      after.id,
      { decision: 'APPROVE_CUSTOMER_DISPOSES' },
      OFFICER,
    );

    expect(refunds.resolveDispute).toHaveBeenCalledWith(after.id, { approved: true });
    expect(repo.insertDecisionAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: OFFICER.id,
        vendorId: 'vendor-1',
        refundId: after.id,
        action: 'DISPUTE_DECIDED',
        beforeState: { status: 'PROCESSING', escrowStatus: 'FROZEN' },
        afterState: {
          status: 'SUCCEEDED',
          escrowStatus: 'REFUNDED',
          decision: 'APPROVE_CUSTOMER_DISPOSES',
          notes: null,
        },
      }),
      {},
    );
    expect(result.status).toBe('SUCCEEDED');
  });

  it('maps a rejection onto approved=false with the reason', async () => {
    const { service, refunds } = await build();

    await service.decide(caseRow().id, { decision: 'REJECT', notes: 'Ảnh không rõ lỗi' }, OFFICER);

    expect(refunds.resolveDispute).toHaveBeenCalledWith(caseRow().id, {
      approved: false,
      notes: 'Ảnh không rõ lỗi',
    });
  });

  it('never calls RefundService when the button does not fit the case', async () => {
    const { service, refunds, repo } = await build({
      findCaseById: vi.fn().mockResolvedValue(caseRow({ isReturnRequired: true })),
    });

    await expect(
      service.decide(caseRow().id, { decision: 'APPROVE_CUSTOMER_DISPOSES' }, OFFICER),
    ).rejects.toBeInstanceOf(DisputeDecisionMismatchError);
    expect(refunds.resolveDispute).not.toHaveBeenCalled();
    expect(repo.insertDecisionAudit).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown case', async () => {
    const { service, refunds } = await build({ findCaseById: vi.fn().mockResolvedValue(null) });

    await expect(
      service.decide(caseRow().id, { decision: 'REJECT', notes: 'abcde' }, OFFICER),
    ).rejects.toBeInstanceOf(DisputeCaseNotFoundError);
    expect(refunds.resolveDispute).not.toHaveBeenCalled();
  });

  it('keeps the committed decision when the audit insert fails', async () => {
    const { service } = await build({
      insertDecisionAudit: vi.fn().mockRejectedValue(new Error('audit down')),
    });

    await expect(
      service.decide(caseRow().id, { decision: 'APPROVE_CUSTOMER_DISPOSES' }, OFFICER),
    ).resolves.toMatchObject({ id: caseRow().id });
  });
});
