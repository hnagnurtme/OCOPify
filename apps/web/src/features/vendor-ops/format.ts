/**
 * The formats this feature repeats.
 *
 * Local to the feature, like `features/vendor-catalog/format.ts`: a helper
 * that knows `minOrderValueMinor` is a vendor-domain fact, not a primitive
 * one. `Intl` picks the symbol and the grouping for the active language, so
 * the English locale reads correctly without a second set of strings.
 */

export function formatPrice(language: string, amount: number | null): string | null {
  if (amount === null) return null;
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

/** Date only: a row is scanned, and a timestamp is noise in a column. */
export function formatDate(language: string, iso: string | null): string | null {
  if (iso === null || iso === '') return null;
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? null : value.toLocaleDateString(language);
}

/** Date and time, for a conversation where the order of the messages matters. */
export function formatDateTime(language: string, iso: string | null): string | null {
  if (iso === null || iso === '') return null;
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? null : value.toLocaleString(language);
}
