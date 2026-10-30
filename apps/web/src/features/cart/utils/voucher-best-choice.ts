export interface VoucherDiscountCalculationInput {
  id: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  minOrderValueMinor: number;
  maxDiscountMinor: number | null;
  isActive?: boolean;
  expiresAt?: string;
}

/**
 * Calculates effective discount amount in minor currency (VND) for a voucher against a given subtotal.
 * Returns 0 if:
 * - Subtotal is below minimum order requirement
 * - Voucher is marked inactive
 * - Voucher has expired
 */
export function calculateVoucherDiscountMinor(
  voucher: VoucherDiscountCalculationInput,
  subtotalMinor: number,
  now: Date = new Date(),
): number {
  if (subtotalMinor <= 0 || subtotalMinor < voucher.minOrderValueMinor) {
    return 0;
  }

  if (voucher.isActive === false) {
    return 0;
  }

  if (voucher.expiresAt && new Date(voucher.expiresAt) <= now) {
    return 0;
  }

  if (voucher.discountType === 'FIXED_AMOUNT') {
    return Math.min(voucher.discountValue, subtotalMinor);
  }

  const rawDiscount = Math.floor((subtotalMinor * voucher.discountValue) / 100);
  const capped =
    typeof voucher.maxDiscountMinor === 'number' && voucher.maxDiscountMinor > 0
      ? Math.min(rawDiscount, voucher.maxDiscountMinor)
      : rawDiscount;

  return Math.min(capped, subtotalMinor);
}

/**
 * Identifies the voucher ID that maximizes buyer savings for the given subtotal.
 * Returns null if no voucher is eligible or all yields 0 discount.
 */
export function findBestChoiceVoucherId(
  vouchers: VoucherDiscountCalculationInput[],
  subtotalMinor: number,
  now: Date = new Date(),
): string | null {
  let maxDiscount = 0;
  let bestId: string | null = null;

  for (const v of vouchers) {
    const discount = calculateVoucherDiscountMinor(v, subtotalMinor, now);
    if (discount > maxDiscount) {
      maxDiscount = discount;
      bestId = v.id;
    }
  }

  return bestId;
}

/**
 * Sorts vouchers intelligently:
 * 1. Eligible vouchers first, ordered by highest discount amount (best choice at top).
 * 2. Ineligible vouchers after, ordered by lowest missing amount to reach eligibility.
 */
export function sortVouchersByBestSavings<T extends VoucherDiscountCalculationInput>(
  vouchers: T[],
  subtotalMinor: number,
  now: Date = new Date(),
): T[] {
  return [...vouchers].sort((a, b) => {
    const aDiscount = calculateVoucherDiscountMinor(a, subtotalMinor, now);
    const bDiscount = calculateVoucherDiscountMinor(b, subtotalMinor, now);

    const aEligible = subtotalMinor >= a.minOrderValueMinor && aDiscount > 0;
    const bEligible = subtotalMinor >= b.minOrderValueMinor && bDiscount > 0;

    if (aEligible && bEligible) {
      // 1. Higher discount first
      if (bDiscount !== aDiscount) {
        return bDiscount - aDiscount;
      }
      // 2. Lower minimum order requirement first
      return a.minOrderValueMinor - b.minOrderValueMinor;
    }

    if (aEligible && !bEligible) return -1;
    if (!aEligible && bEligible) return 1;

    // Both ineligible: prioritize vouchers closest to reaching eligibility
    const aMissing = Math.max(0, a.minOrderValueMinor - subtotalMinor);
    const bMissing = Math.max(0, b.minOrderValueMinor - subtotalMinor);
    return aMissing - bMissing;
  });
}
