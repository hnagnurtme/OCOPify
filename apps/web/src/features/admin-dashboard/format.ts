import { DASHBOARD_TIME_ZONE } from './period';

/**
 * The formats this screen repeats. `Intl` picks grouping and symbols for the
 * active language (rule 11 §F); money arrives in đồng, which has no sub-unit.
 */

const BPS_PER_UNIT = 10_000;

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

export function formatCompactMoney(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amountMinor);
}

/** Basis points as a percentage, one decimal: 320 → "3,2%". */
export function formatRateBps(language: string, bps: number): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(bps / BPS_PER_UNIT);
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

/** A signed difference of two rates in basis points, "-0,5%". */
export function formatRateChange(
  language: string,
  currentBps: number,
  previousBps: number,
): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format((currentBps - previousBps) / BPS_PER_UNIT);
}

/** "07/10" for the chart axis, read in Vietnam time whatever the browser's zone. */
export function formatDayLabel(language: string, day: string): string {
  const value = new Date(`${day}T00:00:00+07:00`);
  if (Number.isNaN(value.getTime())) return day;
  return value.toLocaleDateString(language, {
    day: '2-digit',
    month: '2-digit',
    timeZone: DASHBOARD_TIME_ZONE,
  });
}

/** A full date for the period caption. */
export function formatDate(language: string, iso: string): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return iso;
  return value.toLocaleDateString(language, { timeZone: DASHBOARD_TIME_ZONE });
}
