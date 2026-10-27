/**
 * The formats the overview repeats.
 *
 * Local to the feature, like `features/vendor-finance/format.ts` and
 * `features/vendor-orders/format.ts`: a helper that knows `amountMinor` is a
 * vendor-domain fact, not a primitive one. `Intl` picks the symbol, the
 * grouping and the date order for the active language rather than any literal
 * the drawing writes, which is also what makes the English locale read right.
 */

/** Amounts arrive in minor units; đồng has no sub-unit, so the scale is 1. */
export function formatMoney(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amountMinor);
}

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

/** `ratio` is already 0…1; the tiles never print a percentage over 100. */
export function formatPercent(language: string, ratio: number): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(Math.min(Math.max(ratio, 0), 1));
}

export function formatDateTime(language: string, iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime())
    ? iso
    : value.toLocaleString(language, { dateStyle: 'short', timeStyle: 'short' });
}

export function formatDate(language: string, iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? iso : value.toLocaleDateString(language);
}

/** A day bucket on the trend chart. */
export function formatBucket(language: string, iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime())
    ? iso
    : value.toLocaleDateString(language, { day: '2-digit', month: '2-digit' });
}

/**
 * A share of a whole, with the zero case decided once.
 *
 * A shop with no orders has no cancellation rate, and printing `0%` there
 * reads as "nothing has ever been cancelled" rather than "nothing has
 * happened yet" — which is why the widget hides itself instead when
 * `total` is zero.
 */
export function share(part: number, whole: number): number {
  return whole <= 0 ? 0 : part / whole;
}
