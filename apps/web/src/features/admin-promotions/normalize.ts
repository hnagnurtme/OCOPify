import type {
  PlatformVoucher,
  PlatformVoucherStats,
  RawPlatformVoucher,
  RawPlatformVoucherStats,
} from './types';

/*
 * The one place a response enters the feature. Nullable columns arrive typed
 * `unknown`, so they are narrowed with a runtime check rather than a cast.
 */

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function toPlatformVoucher(raw: RawPlatformVoucher): PlatformVoucher {
  return {
    ...raw,
    description: typeof raw.description === 'string' ? raw.description : null,
    maxDiscountMinor: num(raw.maxDiscountMinor),
    usageLimit: num(raw.usageLimit),
    lockedFields: raw.lockedFields.filter((field) => typeof field === 'string'),
  };
}

export function toPlatformVoucherStats(raw: RawPlatformVoucherStats): PlatformVoucherStats {
  return {
    ...raw,
    budget: {
      allocatedMinor: num(raw.budget.allocatedMinor),
      spentMinor: raw.budget.spentMinor,
    },
  };
}
