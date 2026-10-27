/**
 * The four formats this surface repeats.
 *
 * Local to the feature, like `features/vendor-catalog/format.ts`: a helper
 * that knows `payableMinor` is a money fact of this domain, not a primitive
 * one. `Intl` picks the symbol, the grouping and the date order for the active
 * language rather than any literal Figma writes, which is also what makes the
 * English locale read correctly.
 */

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

/** Date and time: an order desk reads a row by when it arrived today. */
export function formatDateTime(language: string, iso: string | null): string | null {
  if (iso === null || iso === '') return null;
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return null;
  return value.toLocaleString(language, { dateStyle: 'short', timeStyle: 'short' });
}

export function formatDate(language: string, iso: string | null): string | null {
  if (iso === null || iso === '') return null;
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? null : value.toLocaleDateString(language);
}

/** `true` once the confirmation deadline has gone by with no confirmation. */
export function isOverdue(confirmByAt: string | null, confirmedAt: string | null): boolean {
  if (confirmByAt === null || confirmedAt !== null) return false;
  const deadline = new Date(confirmByAt);
  return !Number.isNaN(deadline.getTime()) && deadline.getTime() < Date.now();
}
