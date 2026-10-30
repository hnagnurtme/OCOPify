import { describe, expect, it } from 'vitest';

import {
  calculateVoucherDiscountMinor,
  findBestChoiceVoucherId,
  sortVouchersByBestSavings,
  type VoucherDiscountCalculationInput,
} from '@/features/cart/utils/voucher-best-choice';

describe('voucher-best-choice utility', () => {
  const fixedVoucher: VoucherDiscountCalculationInput = {
    id: 'v-fixed',
    discountType: 'FIXED_AMOUNT',
    discountValue: 20000,
    minOrderValueMinor: 100000,
    maxDiscountMinor: null,
  };

  const percentageVoucher: VoucherDiscountCalculationInput = {
    id: 'v-percent',
    discountType: 'PERCENTAGE',
    discountValue: 15,
    minOrderValueMinor: 100000,
    maxDiscountMinor: 30000,
  };

  const highMinVoucher: VoucherDiscountCalculationInput = {
    id: 'v-high-min',
    discountType: 'FIXED_AMOUNT',
    discountValue: 50000,
    minOrderValueMinor: 500000,
    maxDiscountMinor: null,
  };

  describe('calculateVoucherDiscountMinor', () => {
    it('returns 0 when subtotal is below minOrderValueMinor', () => {
      expect(calculateVoucherDiscountMinor(fixedVoucher, 80000)).toBe(0);
    });

    it('returns fixed amount when subtotal meets minOrderValueMinor', () => {
      expect(calculateVoucherDiscountMinor(fixedVoucher, 150000)).toBe(20000);
    });

    it('caps fixed discount at subtotal', () => {
      const hugeDiscountVoucher: VoucherDiscountCalculationInput = {
        id: 'v-huge',
        discountType: 'FIXED_AMOUNT',
        discountValue: 200000,
        minOrderValueMinor: 50000,
        maxDiscountMinor: null,
      };
      expect(calculateVoucherDiscountMinor(hugeDiscountVoucher, 100000)).toBe(100000);
    });

    it('calculates percentage discount accurately without cap', () => {
      const uncappedPercentVoucher: VoucherDiscountCalculationInput = {
        id: 'v-uncapped',
        discountType: 'PERCENTAGE',
        discountValue: 10,
        minOrderValueMinor: 100000,
        maxDiscountMinor: null,
      };
      // 10% of 200.000 = 20.000
      expect(calculateVoucherDiscountMinor(uncappedPercentVoucher, 200000)).toBe(20000);
    });

    it('caps percentage discount at maxDiscountMinor', () => {
      // 15% of 300.000 = 45.000 > max 30.000 -> capped at 30.000
      expect(calculateVoucherDiscountMinor(percentageVoucher, 300000)).toBe(30000);
    });

    it('returns 0 for inactive or expired vouchers', () => {
      const inactiveVoucher: VoucherDiscountCalculationInput = {
        ...fixedVoucher,
        isActive: false,
      };
      expect(calculateVoucherDiscountMinor(inactiveVoucher, 150000)).toBe(0);

      const expiredVoucher: VoucherDiscountCalculationInput = {
        ...fixedVoucher,
        expiresAt: '2020-01-01T00:00:00Z',
      };
      expect(calculateVoucherDiscountMinor(expiredVoucher, 150000)).toBe(0);
    });
  });

  describe('findBestChoiceVoucherId', () => {
    it('identifies the voucher giving the highest discount among eligible vouchers', () => {
      // At subtotal 200.000:
      // fixedVoucher: 20.000
      // percentageVoucher: 15% of 200.000 = 30.000 (capped at 30k) -> 30.000
      // highMinVoucher: ineligible (min 500k) -> 0
      const bestId = findBestChoiceVoucherId(
        [fixedVoucher, percentageVoucher, highMinVoucher],
        200000,
      );
      expect(bestId).toBe('v-percent');
    });

    it('returns fixed voucher when its discount is higher', () => {
      // At subtotal 120.000:
      // fixedVoucher: 20.000
      // percentageVoucher: 15% of 120.000 = 18.000
      // fixedVoucher gives 20.000 > 18.000
      const bestId = findBestChoiceVoucherId([fixedVoucher, percentageVoucher], 120000);
      expect(bestId).toBe('v-fixed');
    });

    it('returns null when no voucher is eligible', () => {
      const bestId = findBestChoiceVoucherId([fixedVoucher, percentageVoucher], 50000);
      expect(bestId).toBeNull();
    });
  });

  describe('sortVouchersByBestSavings', () => {
    it('sorts eligible vouchers first by highest discount, then ineligible ones by lowest missing amount', () => {
      // Subtotal = 200.000
      // - percentageVoucher: eligible, discount = 30.000 (best)
      // - fixedVoucher: eligible, discount = 20.000
      // - highMinVoucher: ineligible, missing = 300.000
      const sorted = sortVouchersByBestSavings(
        [highMinVoucher, fixedVoucher, percentageVoucher],
        200000,
      );

      expect(sorted.map((v) => v.id)).toEqual(['v-percent', 'v-fixed', 'v-high-min']);
    });
  });
});
