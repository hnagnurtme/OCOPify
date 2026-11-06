import { FINANCE_TIME_ZONE } from './period';

/**
 * The formats the desk repeats. `Intl` picks grouping and symbols for the
 * active language (rule 11 §F); money arrives in đồng, which has no sub-unit.
 */

const MS_PER_HOUR = 60 * 60 * 1000;
const HOURS_PER_DAY = 24;

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

export function formatMoney(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amountMinor);
}

/** A table cell under a "(VND)" header: grouping only, no symbol. */
export function formatAmount(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 0 }).format(amountMinor);
}

export function formatCompactMoney(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amountMinor);
}

/** A signed relative change, "+12,5%"; `null` when there is no base to compare with. */
export function formatRelativeChange(
  language: string,
  current: number,
  previous: number,
): string | null {
  if (previous === 0) return null;
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format((current - previous) / previous);
}

/** "10:30 12/10/2026", read in Vietnam time whatever the browser's zone. */
export function formatDateTime(language: string, iso: string): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return iso;
  return value.toLocaleString(language, {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: FINANCE_TIME_ZONE,
  });
}

/** "07/10" for the chart axis; `day` is `YYYY-MM-DD` in Vietnam time. */
export function formatDayLabel(language: string, day: string): string {
  const value = new Date(`${day}T00:00:00+07:00`);
  if (Number.isNaN(value.getTime())) return day;
  return value.toLocaleDateString(language, {
    day: '2-digit',
    month: '2-digit',
    timeZone: FINANCE_TIME_ZONE,
  });
}

/**
 * What is left of a hold, rounded down: whole days from one day up, whole
 * hours below that. `null` once the release instant has passed.
 */
export function remainingHold(
  releaseAt: string,
  now: Date,
): { unit: 'day' | 'hour'; count: number } | null {
  const left = new Date(releaseAt).getTime() - now.getTime();
  if (Number.isNaN(left) || left <= 0) return null;
  const hours = Math.floor(left / MS_PER_HOUR);
  if (hours >= HOURS_PER_DAY) return { unit: 'day', count: Math.floor(hours / HOURS_PER_DAY) };
  return { unit: 'hour', count: hours };
}

/** "2 giờ trước", relative to `now`, in the active language. */
export function formatRelativeTime(language: string, iso: string, now: Date): string {
  const diffMs = new Date(iso).getTime() - now.getTime();
  if (Number.isNaN(diffMs)) return iso;
  const formatter = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  const minutes = Math.round(diffMs / 60_000);
  if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < HOURS_PER_DAY) return formatter.format(hours, 'hour');
  return formatter.format(Math.round(hours / HOURS_PER_DAY), 'day');
}
