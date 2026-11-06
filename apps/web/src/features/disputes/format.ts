/**
 * The formats the desk repeats. `Intl` picks grouping and symbols for the
 * active language (rule 11 §F); money arrives in đồng, which has no sub-unit.
 */

export const DISPUTE_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

/** A signed whole difference, "+12" / "-5" / "0". */
export function formatSignedCount(language: string, value: number): string {
  return new Intl.NumberFormat(language, { signDisplay: 'exceptZero' }).format(value);
}

/** "85,4 Tr ₫" — the tile figure. */
export function formatCompactMoney(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amountMinor);
}

/** "120.000" — the table figure, the column header names the currency. */
export function formatAmount(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language).format(amountMinor);
}

export function formatDateTime(language: string, iso: string): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return iso;
  return value.toLocaleString(language, {
    timeZone: DISPUTE_TIME_ZONE,
    dateStyle: 'short',
    timeStyle: 'short',
  });
}
