import type { DashboardPeriodRange } from './types';

/**
 * The period control of "Tổng quan" (plan §3.1, DR-0042 chốt 2026-11-01).
 *
 * The URL holds a name (`?period=this-month`), the API only knows instants:
 * this module is the one place a name becomes `[from, to)` in
 * `Asia/Ho_Chi_Minh`. Vietnam has no daylight saving, so one fixed offset is
 * exact, the same reasoning `admin-insights.constants.ts` gives on the server.
 */
export const DASHBOARD_PERIODS = [
  'this-month',
  'last-month',
  'last-30-days',
  'last-7-days',
] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

export const DEFAULT_DASHBOARD_PERIOD: DashboardPeriod = 'this-month';

export const DASHBOARD_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const LAST_DAYS = 30;

export function toDashboardPeriod(value: string | null): DashboardPeriod {
  return DASHBOARD_PERIODS.find((candidate) => candidate === value) ?? DEFAULT_DASHBOARD_PERIOD;
}

/** UTC instant of 00:00 in Vietnam on that calendar day (month may overflow). */
function vnMidnight(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month, day) - VN_OFFSET_MS);
}

/**
 * Whole Vietnamese days only. A running period ends at the start of tomorrow
 * rather than at "now", so the query key stays the same all day instead of
 * changing on every render.
 */
export function resolveDashboardPeriod(period: DashboardPeriod, now: Date): DashboardPeriodRange {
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
    case 'last-7-days':
      return {
        from: vnMidnight(year, month, day + 1 - 7).toISOString(),
        to: tomorrow.toISOString(),
      };
    case 'this-month':
      return { from: vnMidnight(year, month, 1).toISOString(), to: tomorrow.toISOString() };
  }
}

/**
 * Every Vietnamese calendar day in `[from, to)` as `YYYY-MM-DD`. The series is
 * sparse on the wire; the chart needs a column for a quiet day too.
 */
export function daysOf(range: DashboardPeriodRange): string[] {
  const end = new Date(range.to).getTime();
  const days: string[] = [];
  for (let at = new Date(range.from).getTime(); at < end; at += MS_PER_DAY) {
    days.push(new Date(at + VN_OFFSET_MS).toISOString().slice(0, 10));
  }
  return days;
}
