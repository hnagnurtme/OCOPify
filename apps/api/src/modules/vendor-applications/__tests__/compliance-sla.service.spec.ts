import { describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type {
  ComplianceSlaRepository,
  SlaBacklogRow,
} from '@/modules/vendor-applications/compliance-sla.repository.js';
import {
  ComplianceSlaService,
  latestEscalationCutoff,
  nextEscalationAt,
  overdueMinutesAt,
} from '@/modules/vendor-applications/compliance-sla.service.js';
import {
  ApplicationNotAwaitingReviewError,
  EscalationTargetMissingError,
  InvalidComplianceReviewerError,
  VendorApplicationNotFoundError,
} from '@/modules/vendor-applications/errors/index.js';

const TX: Tx = Object.create(null) as Tx;
const HEAD = '11111111-1111-1111-1111-111111111111';
const ACTOR = '22222222-2222-2222-2222-222222222222';
const APP_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const APP_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

function makeService(repo: Partial<ComplianceSlaRepository>) {
  const runAsAdmin = vi.fn(async (_reason: string, fn: (tx: Tx) => Promise<unknown>) => fn(TX));
  const txManager = { runAsAdmin } as unknown as TransactionManager;
  return {
    service: new ComplianceSlaService(txManager, repo as ComplianceSlaRepository),
    runAsAdmin,
  };
}

function backlogRow(overrides: Partial<SlaBacklogRow> = {}): SlaBacklogRow {
  return {
    id: APP_A,
    legalName: 'HTX Nông sản Cầu Đất',
    status: 'SUBMITTED',
    submittedAt: new Date('2026-11-04T01:00:00Z'),
    reviewDueAt: new Date('2026-11-05T01:00:00Z'),
    severity: 'HIGH',
    reviewHoldStatus: null,
    assignedReviewerId: null,
    assignedReviewerName: null,
    escalatedAt: null,
    escalatedToName: null,
    ...overrides,
  };
}

describe('escalation clock (17:00 Asia/Ho_Chi_Minh = 10:00 UTC)', () => {
  it('takes today 17:00 once it has passed', () => {
    expect(latestEscalationCutoff(new Date('2026-11-06T10:30:00Z')).toISOString()).toBe(
      '2026-11-06T10:00:00.000Z',
    );
  });

  it('takes yesterday 17:00 before today 17:00', () => {
    expect(latestEscalationCutoff(new Date('2026-11-06T09:59:00Z')).toISOString()).toBe(
      '2026-11-05T10:00:00.000Z',
    );
  });

  it('counts exactly 17:00 as passed', () => {
    expect(latestEscalationCutoff(new Date('2026-11-06T10:00:00Z')).toISOString()).toBe(
      '2026-11-06T10:00:00.000Z',
    );
  });

  it('crosses a month boundary', () => {
    expect(latestEscalationCutoff(new Date('2026-12-01T03:00:00Z')).toISOString()).toBe(
      '2026-11-30T10:00:00.000Z',
    );
  });

  it('announces the next run strictly after now', () => {
    expect(nextEscalationAt(new Date('2026-11-06T09:00:00Z')).toISOString()).toBe(
      '2026-11-06T10:00:00.000Z',
    );
    expect(nextEscalationAt(new Date('2026-11-06T10:00:00Z')).toISOString()).toBe(
      '2026-11-07T10:00:00.000Z',
    );
  });
});

describe('overdueMinutesAt', () => {
  it('counts whole minutes past the deadline and never goes negative', () => {
    const due = new Date('2026-11-05T00:00:00Z');
    expect(overdueMinutesAt(due, new Date('2026-11-06T07:42:30Z'))).toBe(31 * 60 + 42);
    expect(overdueMinutesAt(due, new Date('2026-11-04T23:00:00Z'))).toBe(0);
  });
});

describe('ComplianceSlaService.getBacklog', () => {
  it('passes the filters through and pages the result', async () => {
    const listBacklog = vi.fn(() =>
      Promise.resolve({
        rows: [
          backlogRow({
            assignedReviewerId: ACTOR,
            assignedReviewerName: 'Nguyễn Minh Anh',
            escalatedAt: new Date('2026-11-05T10:00:00Z'),
            escalatedToName: 'Quản trị tổng',
          }),
        ],
        total: 41,
      }),
    );
    const { service, runAsAdmin } = makeService({ listBacklog });

    const page = await service.getBacklog(
      { page: 2, limit: 20, severity: 'HIGH', overdue: 'FROM_24H_TO_72H' },
      new Date('2026-11-06T07:42:00Z'),
    );

    expect(runAsAdmin).toHaveBeenCalledWith('compliance:sla-backlog', expect.any(Function));
    expect(listBacklog).toHaveBeenCalledWith(
      { severity: 'HIGH', overdue: 'FROM_24H_TO_72H' },
      2,
      20,
      TX,
    );
    expect(page.meta).toEqual({ page: 2, limit: 20, total: 41, totalPages: 3 });
    expect(page.items[0]).toMatchObject({
      id: APP_A,
      overdueMinutes: 30 * 60 + 42,
      assignedReviewer: { id: ACTOR, fullName: 'Nguyễn Minh Anh' },
      escalatedAt: '2026-11-05T10:00:00.000Z',
      escalatedToName: 'Quản trị tổng',
    });
  });
});

describe('ComplianceSlaService.escalate', () => {
  it('escalates to the head, records each row and reports the skipped ones', async () => {
    const escalate = vi.fn(() => Promise.resolve([{ id: APP_A, legalName: 'A' }]));
    const recordEvent = vi.fn(() => Promise.resolve());
    const audit = vi.fn(() => Promise.resolve());
    const { service } = makeService({
      findEscalationHead: vi.fn(() => Promise.resolve(HEAD)),
      escalate,
      recordEvent,
      audit,
    });
    const now = new Date('2026-11-06T03:00:00Z');

    const result = await service.escalate([APP_A, APP_B, APP_A], ACTOR, now);

    expect(escalate).toHaveBeenCalledWith([APP_A, APP_B], HEAD, now, TX);
    expect(result).toEqual({ escalatedIds: [APP_A], skippedIds: [APP_B] });
    expect(recordEvent).toHaveBeenCalledWith(
      APP_A,
      ACTOR,
      'APPLICATION_ESCALATED',
      { escalatedTo: HEAD, source: 'MANUAL' },
      TX,
    );
    expect(audit).toHaveBeenCalledWith(
      ACTOR,
      'VENDOR_APPLICATION_ESCALATED',
      APP_A,
      null,
      expect.objectContaining({ escalatedTo: HEAD, source: 'MANUAL' }),
      TX,
    );
  });

  it('refuses when no full platform admin is active (Q48)', async () => {
    const { service } = makeService({ findEscalationHead: vi.fn(() => Promise.resolve(null)) });
    await expect(service.escalate([APP_A], ACTOR)).rejects.toBeInstanceOf(
      EscalationTargetMissingError,
    );
  });
});

describe('ComplianceSlaService.runScheduledEscalation', () => {
  it('escalates the rows due at the latest 17:00 as the system', async () => {
    const findDueForAutoEscalation = vi.fn(() => Promise.resolve([APP_A, APP_B]));
    const escalate = vi.fn(() =>
      Promise.resolve([
        { id: APP_A, legalName: 'A' },
        { id: APP_B, legalName: 'B' },
      ]),
    );
    const audit = vi.fn(() => Promise.resolve());
    const recordEvent = vi.fn(() => Promise.resolve());
    const { service } = makeService({
      findEscalationHead: vi.fn(() => Promise.resolve(HEAD)),
      findDueForAutoEscalation,
      escalate,
      audit,
      recordEvent,
    });
    const now = new Date('2026-11-06T10:05:00Z');

    await expect(service.runScheduledEscalation(now)).resolves.toBe(2);

    expect(findDueForAutoEscalation).toHaveBeenCalledWith(
      new Date('2026-11-06T10:00:00Z'),
      expect.any(Number),
      TX,
    );
    expect(audit).toHaveBeenCalledTimes(2);
    expect(audit).toHaveBeenCalledWith(
      null,
      'VENDOR_APPLICATION_ESCALATED',
      APP_A,
      null,
      expect.objectContaining({ source: 'SYSTEM_CRON' }),
      TX,
    );
    // `vendor_application_events.actor_id` is NOT NULL: the system writes none.
    expect(recordEvent).not.toHaveBeenCalled();
  });

  it('does nothing without a head to receive the batch', async () => {
    const findDueForAutoEscalation = vi.fn();
    const { service } = makeService({
      findEscalationHead: vi.fn(() => Promise.resolve(null)),
      findDueForAutoEscalation,
    });
    await expect(service.runScheduledEscalation()).resolves.toBe(0);
    expect(findDueForAutoEscalation).not.toHaveBeenCalled();
  });
});

describe('ComplianceSlaService.triage', () => {
  const current = {
    id: APP_A,
    status: 'SUBMITTED',
    severity: 'NORMAL' as const,
    reviewHoldStatus: null,
    assignedReviewerId: null,
  };

  it('writes the change, the event and the audit, then answers with the row', async () => {
    const applyTriage = vi.fn(() => Promise.resolve());
    const recordEvent = vi.fn(() => Promise.resolve());
    const audit = vi.fn(() => Promise.resolve());
    const { service } = makeService({
      findForUpdate: vi.fn(() => Promise.resolve(current)),
      isReviewer: vi.fn(() => Promise.resolve(true)),
      applyTriage,
      recordEvent,
      audit,
      findBacklogRow: vi.fn(() =>
        Promise.resolve(backlogRow({ severity: 'CRITICAL', assignedReviewerId: ACTOR })),
      ),
    });
    const now = new Date('2026-11-06T03:00:00Z');

    const item = await service.triage(
      APP_A,
      { assignedReviewerId: ACTOR, severity: 'CRITICAL' },
      ACTOR,
      now,
    );

    const after = { assignedReviewerId: ACTOR, severity: 'CRITICAL', reviewHoldStatus: null };
    expect(applyTriage).toHaveBeenCalledWith(APP_A, after, now, TX);
    expect(recordEvent).toHaveBeenCalledWith(APP_A, ACTOR, 'APPLICATION_TRIAGED', after, TX);
    expect(audit).toHaveBeenCalledWith(
      ACTOR,
      'VENDOR_APPLICATION_TRIAGED',
      APP_A,
      { assignedReviewerId: null, severity: 'NORMAL', reviewHoldStatus: null },
      after,
      TX,
    );
    expect(item.severity).toBe('CRITICAL');
  });

  it('writes nothing when the body changes nothing', async () => {
    const applyTriage = vi.fn();
    const { service } = makeService({
      findForUpdate: vi.fn(() => Promise.resolve(current)),
      applyTriage,
      findBacklogRow: vi.fn(() => Promise.resolve(backlogRow())),
    });
    await service.triage(APP_A, { severity: 'NORMAL' }, ACTOR);
    expect(applyTriage).not.toHaveBeenCalled();
  });

  it('refuses a missing hồ sơ, a decided one and a reviewer outside the desk', async () => {
    const missing = makeService({ findForUpdate: vi.fn(() => Promise.resolve(null)) });
    await expect(missing.service.triage(APP_A, {}, ACTOR)).rejects.toBeInstanceOf(
      VendorApplicationNotFoundError,
    );

    const decided = makeService({
      findForUpdate: vi.fn(() => Promise.resolve({ ...current, status: 'ACCEPTED' })),
    });
    await expect(decided.service.triage(APP_A, {}, ACTOR)).rejects.toBeInstanceOf(
      ApplicationNotAwaitingReviewError,
    );

    const outsider = makeService({
      findForUpdate: vi.fn(() => Promise.resolve(current)),
      isReviewer: vi.fn(() => Promise.resolve(false)),
    });
    await expect(
      outsider.service.triage(APP_A, { assignedReviewerId: HEAD }, ACTOR),
    ).rejects.toBeInstanceOf(InvalidComplianceReviewerError);
  });
});
