import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type * as schema from '@/core/database/schema/index.js';
import {
  assessDispute,
  defaultDisputeReasonCode,
  isAcceptedEvidenceUrl,
  isDisputeIntakeReason,
  openDisputeForRefund,
  quotaWindowStart,
} from '@/modules/payments/refunds/dispute-intake.js';

/** The intake evaluator of plan/10 step 4f: Q51 (150k, 2 hours) and Q52 (2 per 12 months). */
describe('assessDispute', () => {
  const base = {
    claimedAmountMinor: 150_000,
    isReturnRequired: false,
    reasonCode: 'QUALITY_ISSUE' as const,
    quotaUsed: 0,
  };

  it('fast-tracks a small claim without return inside the quota (150k inclusive)', () => {
    expect(assessDispute(base)).toEqual({
      isSmallClaim: true,
      isQuotaExceeded: false,
      isNearExpiryException: false,
      isFastTrack: true,
    });
  });

  it('does not fast-track above 150k or with a return', () => {
    expect(assessDispute({ ...base, claimedAmountMinor: 150_001 }).isFastTrack).toBe(false);
    expect(assessDispute({ ...base, isReturnRequired: true }).isFastTrack).toBe(false);
  });

  it('stops fast-tracking at two fast refunds in the window', () => {
    expect(assessDispute({ ...base, quotaUsed: 1 }).isFastTrack).toBe(true);
    const third = assessDispute({ ...base, quotaUsed: 2 });
    expect(third.isQuotaExceeded).toBe(true);
    expect(third.isFastTrack).toBe(false);
  });

  it('never lets the customer-chosen NEAR_EXPIRY reason skip the quota', () => {
    const overQuota = assessDispute({ ...base, reasonCode: 'NEAR_EXPIRY', quotaUsed: 5 });
    expect(overQuota.isNearExpiryException).toBe(false);
    expect(overQuota.isFastTrack).toBe(false);
  });

  it('sends a near-expiry claim to an officer even inside the quota', () => {
    const inQuota = assessDispute({ ...base, reasonCode: 'NEAR_EXPIRY', quotaUsed: 0 });
    expect(inQuota).toEqual({
      isSmallClaim: true,
      isQuotaExceeded: false,
      isNearExpiryException: false,
      isFastTrack: false,
    });
  });
});

describe('isDisputeIntakeReason & defaultDisputeReasonCode', () => {
  it('routes all buyer-facing complaint reasons into the dispute queue', () => {
    expect(isDisputeIntakeReason('PERISHABLE_DAMAGED')).toBe(true);
    expect(isDisputeIntakeReason('QUALITY_DISPUTE')).toBe(true);
    expect(isDisputeIntakeReason('GOODS_RETURNED')).toBe(true);
    expect(isDisputeIntakeReason('DISPUTE_WON')).toBe(true);
    expect(isDisputeIntakeReason('USER_CANCEL')).toBe(false);
    expect(isDisputeIntakeReason('VENDOR_REJECT')).toBe(false);
    expect(isDisputeIntakeReason('RTO_RETURNED')).toBe(false);
  });

  it('maps buyer refund reasons to sensible default dispute reason codes', () => {
    expect(defaultDisputeReasonCode('PERISHABLE_DAMAGED')).toBe('DAMAGED');
    expect(defaultDisputeReasonCode('GOODS_RETURNED')).toBe('WRONG_ITEM');
    expect(defaultDisputeReasonCode('QUALITY_DISPUTE')).toBe('QUALITY_ISSUE');
    expect(defaultDisputeReasonCode('DISPUTE_WON')).toBe('QUALITY_ISSUE');
  });
});

describe('isAcceptedEvidenceUrl', () => {
  const local = 'http://localhost:9000/ocopify-media-public';

  it('always accepts https', () => {
    expect(isAcceptedEvidenceUrl('https://cdn.example.com/a.jpg')).toBe(true);
  });

  it('accepts http only under the configured http public domain', () => {
    expect(isAcceptedEvidenceUrl(`${local}/refund-evidence/a.jpg`, local)).toBe(true);
    expect(isAcceptedEvidenceUrl(`${local}/refund-evidence/a.jpg`, `${local}/`)).toBe(true);
    expect(isAcceptedEvidenceUrl('http://evil.example.com/a.jpg', local)).toBe(false);
    expect(isAcceptedEvidenceUrl(`${local}-other/a.jpg`, local)).toBe(false);
  });

  it('refuses http when no http public domain is configured', () => {
    expect(isAcceptedEvidenceUrl(`${local}/a.jpg`)).toBe(false);
    expect(isAcceptedEvidenceUrl(`${local}/a.jpg`, 'https://cdn.example.com')).toBe(false);
  });
});

describe('quotaWindowStart', () => {
  it('goes back twelve calendar months', () => {
    expect(quotaWindowStart(new Date('2026-11-06T05:00:00.000Z')).toISOString()).toBe(
      '2025-11-06T05:00:00.000Z',
    );
  });
});

describe('openDisputeForRefund', () => {
  const dialect = new PgDialect();
  const refund = {
    id: 'refund-1',
    buyerId: 'buyer-1',
    amountMinor: 100_000,
    isReturnRequired: false,
    notes: 'Hộp bục',
  } as unknown as schema.Refund;
  const subOrder = {
    id: 'sub-1',
    vendorId: 'vendor-1',
    subOrderCode: 'SO-1',
  } as unknown as schema.SubOrder;

  function fakeTx(quotaUsed: number) {
    const calls: string[] = [];
    const values = vi.fn();
    const tx = {
      execute: vi.fn((query: SQL) => {
        calls.push('lock');
        return Promise.resolve(dialect.sqlToQuery(query));
      }),
      select: vi.fn(() => ({
        from: () => ({
          where: () => {
            calls.push('count');
            return Promise.resolve([{ total: quotaUsed }]);
          },
        }),
      })),
      insert: vi.fn(() => ({
        values: (row: Record<string, unknown>) => {
          values(row);
          calls.push('insert');
          return { returning: () => Promise.resolve([{ id: 'dispute-1', ...row }]) };
        },
      })),
    };
    return { tx: tx as unknown as Tx, raw: tx, calls, values };
  }

  it('takes the per-buyer advisory lock before counting the quota and inserting', async () => {
    const { tx, raw, calls } = fakeTx(0);
    await openDisputeForRefund(tx, {
      refund,
      subOrder,
      reasonCode: 'QUALITY_ISSUE',
      evidenceUrls: [],
      now: new Date('2026-11-06T05:00:00.000Z'),
    });

    expect(calls).toEqual(['lock', 'count', 'insert']);
    const lockQuery = raw.execute.mock.calls[0]?.[0];
    if (lockQuery === undefined) throw new Error('no lock taken');
    const lock = dialect.sqlToQuery(lockQuery);
    expect(lock.sql).toContain('pg_advisory_xact_lock');
    expect(lock.sql).toContain('hashtext');
    expect(lock.params).toEqual(['buyer-1']);
  });

  it('stores a NEAR_EXPIRY claim as a manual case, without the exception flag', async () => {
    const { tx, values } = fakeTx(2);
    await openDisputeForRefund(tx, {
      refund,
      subOrder,
      reasonCode: 'NEAR_EXPIRY',
      evidenceUrls: [],
      now: new Date('2026-11-06T05:00:00.000Z'),
    });
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        reasonCode: 'NEAR_EXPIRY',
        isFastTrack: false,
        isNearExpiryException: false,
        autoResolveAt: null,
      }),
    );
  });
});
