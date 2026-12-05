export interface VendorPeriodRange {
  from: string;
  to: string;
}

export const VENDOR_DASHBOARD_PERIODS = [
  'last-7-days',
  'last-30-days',
  'this-month',
  'last-month',
] as const;

export type VendorDashboardPeriod = (typeof VENDOR_DASHBOARD_PERIODS)[number];

export const DEFAULT_VENDOR_DASHBOARD_PERIOD: VendorDashboardPeriod = 'last-30-days';

export const VENDOR_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Retained for callers without an explicit URL period. */
export const DASHBOARD_PERIOD = {} as const;

export function toVendorDashboardPeriod(value: string | null): VendorDashboardPeriod {
  return (
    VENDOR_DASHBOARD_PERIODS.find((candidate) => candidate === value) ??
    DEFAULT_VENDOR_DASHBOARD_PERIOD
  );
}

function vnMidnight(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day) - VN_OFFSET_MS);
}

export function resolveVendorDashboardPeriod(
  period: VendorDashboardPeriod,
  now: Date,
): VendorPeriodRange {
  const local = new Date(now.getTime() + VN_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = local.getUTCDate();
  const tomorrow = vnMidnight(year, month, day + 1);

  switch (period) {
    case 'last-7-days':
      return {
        from: vnMidnight(year, month, day + 1 - 7).toISOString(),
        to: tomorrow.toISOString(),
      };
    case 'last-30-days':
      return {
        from: vnMidnight(year, month, day + 1 - 30).toISOString(),
        to: tomorrow.toISOString(),
      };
    case 'this-month':
      return {
        from: vnMidnight(year, month, 1).toISOString(),
        to: tomorrow.toISOString(),
      };
    case 'last-month':
      return {
        from: vnMidnight(year, month - 1, 1).toISOString(),
        to: vnMidnight(year, month, 1).toISOString(),
      };
  }
}
