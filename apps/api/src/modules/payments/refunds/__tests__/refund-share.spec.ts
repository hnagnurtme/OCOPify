import { describe, expect, it } from 'vitest';

import { netOfRefund } from '@/modules/admin-finance/finance-payouts.service.js';
import { refundShare } from '@/modules/payments/refunds/refund-share.js';

describe('refundShare (DR-0057 C1)', () => {
  it('gives the platform its commission on the refunded part and the shop the rest', () => {
    expect(refundShare(100_000, 800)).toEqual({
      vendorBorneMinor: 92_000,
      platformBorneMinor: 8_000,
    });
  });

  it('rounds the platform share down so the shares always sum to the amount', () => {
    const share = refundShare(12_345, 800);
    expect(share.platformBorneMinor).toBe(987);
    expect(share.vendorBorneMinor + share.platformBorneMinor).toBe(12_345);
  });
});

describe('netOfRefund (DR-0057 B8)', () => {
  it('takes each share off the matching amount and leaves the rest whole', () => {
    const subOrder = {
      id: 's1',
      payableMinor: 230_000,
      vendorNetEarningMinor: 184_000,
      commissionAmountMinor: 16_000,
      subOrderValueMinor: 200_000,
    };
    expect(netOfRefund(subOrder, { vendorBorneMinor: 46_000, platformBorneMinor: 4_000 })).toEqual({
      id: 's1',
      payableMinor: 180_000,
      vendorNetEarningMinor: 138_000,
      commissionAmountMinor: 12_000,
      subOrderValueMinor: 200_000,
    });
  });
});
