/**
 * The formats this feature repeats.
 *
 * Local to the feature, like `features/vendor-ops/format.ts`: a helper that
 * knows `amountMinor` is a vendor-domain fact, not a primitive one. `Intl`
 * picks the symbol and the grouping for the active language.
 */

/** Amounts arrive in minor units; đồng has no sub-unit, so the scale is 1. */
export function formatMoney(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amountMinor);
}

/** The short form the KPI tiles and the chart axis use. */
export function formatCompactMoney(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amountMinor);
}

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

export function formatDate(language: string, iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? iso : value.toLocaleDateString(language);
}

export function formatDateTime(language: string, iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? iso : value.toLocaleString(language);
}

/**
 * The chart's bucket label. A day bucket prints a date, a month bucket prints
 * month and year: printing "01/02/2026" under a month column invites reading
 * it as a single day's takings.
 */
export function formatBucket(
  language: string,
  iso: string,
  granularity: 'day' | 'week' | 'month',
): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return iso;

  if (granularity === 'month') {
    return value.toLocaleDateString(language, { month: 'short', year: 'numeric' });
  }

  return value.toLocaleDateString(language, { day: '2-digit', month: '2-digit' });
}
