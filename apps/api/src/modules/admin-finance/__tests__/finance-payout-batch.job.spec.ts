import { describe, expect, it, vi } from 'vitest';

import {
  automaticPayoutPeriod,
  FinancePayoutBatchJob,
} from '@/modules/admin-finance/finance-payout-batch.job.js';
import {
  type FinancePayoutsService,
  payoutWindow,
} from '@/modules/admin-finance/finance-payouts.service.js';

describe('automatic payout batch (DR-0066)', () => {
  it('draws on the 1st and the 15th by the Vietnamese calendar', () => {
    // 17:00 UTC on 31 December is already 1 January in Vietnam.
    expect(automaticPayoutPeriod(new Date('2026-12-31T17:00:00Z'))).toEqual({
      periodStart: '2026-10-01',
      periodEnd: '2026-12-31',
    });
    expect(automaticPayoutPeriod(new Date('2026-12-31T16:59:00Z'))).toBeNull();
    expect(automaticPayoutPeriod(new Date('2027-01-15T03:00:00Z'))?.periodEnd).toBe('2027-01-14');
    expect(automaticPayoutPeriod(new Date('2027-01-16T03:00:00Z'))).toBeNull();
  });

  it('asks for a period a batch accepts', () => {
    const period = automaticPayoutPeriod(new Date('2027-03-01T03:00:00Z'));
    expect(() => payoutWindow(period?.periodStart ?? '', period?.periodEnd ?? '')).not.toThrow();
  });

  it('does nothing on other days and survives a failure', async () => {
    const createAutomaticBatch = vi.fn().mockRejectedValue(new Error('db down'));
    const payouts: Partial<FinancePayoutsService> = { createAutomaticBatch };
    const job = new FinancePayoutBatchJob(payouts as FinancePayoutsService);

    expect(await job.sweep(new Date('2027-01-02T03:00:00Z'))).toBe(false);
    expect(createAutomaticBatch).not.toHaveBeenCalled();
    expect(await job.sweep(new Date('2027-01-01T03:00:00Z'))).toBe(false);

    createAutomaticBatch.mockResolvedValue('KCT-20261231-ABCD');
    expect(await job.sweep(new Date('2027-01-01T04:00:00Z'))).toBe(true);
  });
});
