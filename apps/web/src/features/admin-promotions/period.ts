/**
 * The stats endpoint counts a month in Vietnam time (UTC+7) whatever the
 * browser's zone, so "this month" is worked out the same way here. Otherwise a
 * reviewer in another zone on the first evening of a month would be offered the
 * previous one as "Tháng này".
 */

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** How many months the period select offers, the current one included. */
export const PERIOD_MONTH_COUNT = 12;

export function isMonth(value: string | null): value is string {
  return value !== null && MONTH_PATTERN.test(value);
}

function toMonth(year: number, monthIndex: number): string {
  const normalized = new Date(Date.UTC(year, monthIndex, 1));
  const month = String(normalized.getUTCMonth() + 1).padStart(2, '0');
  return `${String(normalized.getUTCFullYear())}-${month}`;
}

export function currentVnMonth(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + VN_OFFSET_MS);
  return toMonth(shifted.getUTCFullYear(), shifted.getUTCMonth());
}

/** `2026-01` → `2025-12`. */
export function previousMonth(month: string): string {
  const [yearText = '', monthText = ''] = month.split('-');
  return toMonth(Number(yearText), Number(monthText) - 2);
}

/** The current month first, then the ones before it. */
export function recentMonths(current: string, count: number = PERIOD_MONTH_COUNT): string[] {
  const months: string[] = [current];
  let cursor = current;
  while (months.length < count) {
    cursor = previousMonth(cursor);
    months.push(cursor);
  }
  return months;
}

/** `2026-10` → `{ month: '10', year: '2026' }` for the i18n label. */
export function monthParts(month: string): { month: string; year: string } {
  const [year = '', monthText = ''] = month.split('-');
  return { month: monthText, year };
}
