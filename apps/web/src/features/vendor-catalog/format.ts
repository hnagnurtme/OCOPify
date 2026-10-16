/**
 * The three formats this screen repeats. Local to the feature because
 * `shared/hooks/use-formatters` does not exist yet, and because a currency
 * helper that knows `priceMinor` is a product-domain fact rather than a
 * primitive one.
 *
 * Figma writes the price two ways on two frames (`350.000đ` and `168.000₫`).
 * Neither is copied: `Intl` picks the symbol and the grouping for the active
 * language, which is also what makes the English locale read correctly
 * (`plan/02-vendor-catalog.md` §10).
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

/** Date only: a catalogue row is scanned, and a timestamp is noise in a column. */
export function formatDate(language: string, iso: string | null): string | null {
  if (iso === null || iso === '') return null;
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? null : value.toLocaleDateString(language);
}
