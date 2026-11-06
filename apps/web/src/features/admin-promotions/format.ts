/**
 * The formats this screen repeats. `Intl` picks the symbol and grouping for the
 * active language, so English reads correctly without a second set of strings.
 */

export function formatPrice(language: string, amount: number): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

/** The budget tile compares two large sums at a glance, so it rounds them. */
export function formatCompactPrice(language: string, amount: number): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount);
}

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

export function formatDate(language: string, iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime())
    ? iso
    : value.toLocaleDateString(language, { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** `<input type="datetime-local">` speaks local time without a zone. */
export function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function localInputToIso(localValue: string): string {
  return new Date(localValue).toISOString();
}

/** `''` means "leave the column null", which every optional column allows. */
export function optionalInt(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

export function requiredInt(value: string): number {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}
