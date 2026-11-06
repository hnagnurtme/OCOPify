import { describe, expect, it } from 'vitest';

import { assessDispute, quotaWindowStart } from '@/modules/payments/refunds/dispute-intake.js';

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

  it('lets a near-expiry complaint through the quota, not through the ceiling', () => {
    const nearExpiry = { ...base, reasonCode: 'NEAR_EXPIRY' as const, quotaUsed: 5 };
    expect(assessDispute(nearExpiry).isFastTrack).toBe(true);
    expect(assessDispute({ ...nearExpiry, claimedAmountMinor: 200_000 }).isFastTrack).toBe(false);
  });
});

describe('quotaWindowStart', () => {
  it('goes back twelve calendar months', () => {
    expect(quotaWindowStart(new Date('2026-11-06T05:00:00.000Z')).toISOString()).toBe(
      '2025-11-06T05:00:00.000Z',
    );
  });
});
