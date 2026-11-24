import { describe, expect, it } from 'vitest';

import { CartFinancialCalculator } from '@/modules/cart/cart.calculator.js';
import {
  COD_BLOCKED_REASON,
  codBlockReason,
  codRefusalWindowStart,
} from '@/modules/cart/cod-restriction.js';

describe('COD restriction after refused parcels (DR-0057 A7)', () => {
  it('keeps COD open below two customer-fault refusals', () => {
    expect(codBlockReason(0)).toBeNull();
    expect(codBlockReason(1)).toBeNull();
  });

  it('closes COD from the second refusal', () => {
    expect(codBlockReason(2)).toBe(COD_BLOCKED_REASON);
    expect(codBlockReason(5)).toBe(COD_BLOCKED_REASON);
  });

  it('looks back twelve calendar months', () => {
    expect(codRefusalWindowStart(new Date('2026-11-24T10:00:00.000Z')).toISOString()).toBe(
      '2025-11-24T10:00:00.000Z',
    );
  });

  it('turns the whole cart COD-ineligible with the buyer reason', () => {
    const result = CartFinancialCalculator.calculate({
      items: [],
      vendorVouchersMap: new Map(),
      platformVoucher: null,
      deliveryAddress: null,
      buyerCodBlockReason: COD_BLOCKED_REASON,
    });
    expect(result.summary.isCodEligible).toBe(false);
    expect(result.summary.codIneligibilityReason).toBe(COD_BLOCKED_REASON);
  });

  it('leaves an empty cart COD-eligible without a block', () => {
    const result = CartFinancialCalculator.calculate({
      items: [],
      vendorVouchersMap: new Map(),
      platformVoucher: null,
      deliveryAddress: null,
    });
    expect(result.summary.isCodEligible).toBe(true);
  });
});
