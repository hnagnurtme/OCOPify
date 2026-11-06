import type { FinancePeriodRange } from './types';

/**
 * The period control of the finance overview (DR-0045 §4). The URL holds a
 * name (`?period=this-month`), the API only knows instants: this module is the
 * one place a name becomes `[from, to)` in `Asia/Ho_Chi_Minh`. Vietnam has no
 * daylight saving, so one fixed offset is exact.
 */
export const FINANCE_PERIODS = ['this-month', 'last-month', 'last-30-days'] as const;
export type FinancePeriod = (typeof FINANCE_PERIODS)[number];

export const DEFAULT_FINANCE_PERIOD: FinancePeriod = 'this-month';

export const FINANCE_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const LAST_DAYS = 30;

export function toFinancePeriod(value: string | null): FinancePeriod {
  return FINANCE_PERIODS.find((candidate) => candidate === value) ?? DEFAULT_FINANCE_PERIOD;
}

/** UTC instant of 00:00 in Vietnam on that calendar day (month may overflow). */
function vnMidnight(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day) - VN_OFFSET_MS);
}

/**
 * Whole Vietnamese days only. A running period ends at the start of tomorrow
 * rather than at "now", so the query key stays the same all day.
 */
export function resolveFinancePeriod(period: FinancePeriod, now: Date): FinancePeriodRange {
  const local = new Date(now.getTime() + VN_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const day = local.getUTCDate();
  const tomorrow = vnMidnight(year, month, day + 1);

  switch (period) {
    case 'last-month':
      return {
        from: vnMidnight(year, month - 1, 1).toISOString(),
        to: vnMidnight(year, month, 1).toISOString(),
      };
    case 'last-30-days':
      return {
        from: vnMidnight(year, month, day + 1 - LAST_DAYS).toISOString(),
        to: tomorrow.toISOString(),
      };
    case 'this-month':
      return { from: vnMidnight(year, month, 1).toISOString(), to: tomorrow.toISOString() };
  }
}
