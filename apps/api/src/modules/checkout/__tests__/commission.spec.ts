import { describe, expect, it } from 'vitest';

import {
  CATEGORY_COMMISSION_BPS,
  commissionBpsFor,
  DEFAULT_COMMISSION_BPS,
  packageCommission,
} from '@/modules/checkout/commission.js';

describe('commission by category (DR-0066)', () => {
  it('keeps every rate inside the 3–5% of the spec', () => {
    for (const bps of [...Object.values(CATEGORY_COMMISSION_BPS), DEFAULT_COMMISSION_BPS]) {
      expect(bps).toBeGreaterThanOrEqual(300);
      expect(bps).toBeLessThanOrEqual(500);
    }
  });

  it('uses the category, then its parent, then the default', () => {
    expect(commissionBpsFor('thuc-pham', 'thu-cong-my-nghe')).toBe(300);
    expect(commissionBpsFor('gom-su', 'thu-cong-my-nghe')).toBe(500);
    expect(commissionBpsFor('gom-su', null)).toBe(DEFAULT_COMMISSION_BPS);
    expect(commissionBpsFor(null, null)).toBe(DEFAULT_COMMISSION_BPS);
  });

  it('charges a one-category package its own rate on the value after the voucher', () => {
    const lines = [
      { lineTotalMinor: 60_000, rateBps: 300 },
      { lineTotalMinor: 40_000, rateBps: 300 },
    ];
    expect(packageCommission(lines, 90_000)).toEqual({ amountMinor: 2_700, rateBps: 300 });
  });

  it('charges each line its own rate, with the voucher spread by value', () => {
    const lines = [
      { lineTotalMinor: 100_000, rateBps: 300 },
      { lineTotalMinor: 100_000, rateBps: 500 },
    ];
    // 80,000 each after a 40,000 voucher: 2,400 + 4,000.
    expect(packageCommission(lines, 160_000)).toEqual({ amountMinor: 6_400, rateBps: 400 });
  });

  it('never lets a refund share computed from the rate exceed the commission', () => {
    const lines = [
      { lineTotalMinor: 33_333, rateBps: 300 },
      { lineTotalMinor: 77_777, rateBps: 500 },
      { lineTotalMinor: 1, rateBps: 400 },
    ];
    const value = 101_111;
    const { amountMinor, rateBps } = packageCommission(lines, value);
    expect(Math.floor((value * rateBps) / 10_000)).toBeLessThanOrEqual(amountMinor);
  });

  it('charges nothing when the voucher covers the whole package', () => {
    expect(packageCommission([{ lineTotalMinor: 50_000, rateBps: 500 }], 0).amountMinor).toBe(0);
  });
});
