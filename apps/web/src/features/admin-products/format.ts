/**
 * The three formats this screen repeats.
 *
 * Local to the feature rather than imported from `features/vendor-catalog`:
 * that feature does not export them through its `index.ts`, and a cross-feature
 * deep import is what `no-restricted-imports` exists to stop. The behaviour is
 * deliberately identical to the vendor surface, because a price that reads one
 * way on `/vendor/products` and another on `/admin/products` is two screens
 * disagreeing about the same row (DR-0018).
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

/** Date only: a queue row is scanned, and a timestamp is noise in a column. */
export function formatDate(language: string, iso: string | null): string | null {
  if (iso === null || iso === '') return null;
  const value = new Date(iso);
  return Number.isNaN(value.getTime()) ? null : value.toLocaleDateString(language);
}

/**
 * The first segment of a UUID, for the one cell that has nothing better to
 * print. Never shown on its own — the cell says in words that the shop's name
 * could not be resolved, and this is the fragment that lets a reviewer match it
 * against a record (DR-0018, decision 6).
 */
export function shortId(id: string): string {
  return id.split('-')[0] ?? id;
}
