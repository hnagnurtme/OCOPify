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

/**
 * How long is left on a deadline, as a number and the unit it is counted in.
 *
 * Figma's SLA cell writes a duration ("Còn 18h"), not an instant: a shift reads
 * "eighteen hours left" at a glance and has to subtract to get the same thing
 * out of "01/10/2026 09:18". The unit is returned rather than a finished string
 * so the locale file owns the wording and the plural — `Intl.RelativeTimeFormat`
 * would word it as "in 18 hours", which is a point in time again.
 *
 * `null` once the deadline is gone: past that, the row says "Quá hạn" instead,
 * and a negative duration rendered as a duration reads as time still left.
 */
export type RemainingUnit = 'minutes' | 'hours' | 'days';

export interface RemainingTime {
  unit: RemainingUnit;
  value: number;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function remainingUntil(iso: string | null): RemainingTime | null {
  if (iso === null || iso === '') return null;
  const deadline = new Date(iso);
  if (Number.isNaN(deadline.getTime())) return null;

  const left = deadline.getTime() - Date.now();
  if (left <= 0) return null;

  if (left >= DAY_MS) return { unit: 'days', value: Math.floor(left / DAY_MS) };
  if (left >= HOUR_MS) return { unit: 'hours', value: Math.floor(left / HOUR_MS) };
  return { unit: 'minutes', value: Math.max(1, Math.floor(left / MINUTE_MS)) };
}

/** `true` once the confirmation deadline has gone by with no confirmation. */
export function isOverdue(confirmByAt: string | null, confirmedAt: string | null): boolean {
  if (confirmByAt === null || confirmedAt !== null) return false;
  const deadline = new Date(confirmByAt);
  return !Number.isNaN(deadline.getTime()) && deadline.getTime() < Date.now();
}

/**
 * What `sub_orders.cancel_reason` says about the cancellation desk.
 *
 * The column is the only place the server keeps the state, as a prefix on the
 * text: the buyer's request while it waits, the shop's refusal once it has
 * answered. A cancelled order's reason is plain text with no prefix.
 */
const BUYER_REQUEST_PREFIX = '[YÊU CẦU HỦY]';
const SHOP_REFUSAL_PREFIX = '[TỪ CHỐI HỦY]';

export interface CancelNote {
  kind: 'buyerRequest' | 'shopRefusal' | 'plain';
  text: string;
}

export function readCancelNote(reason: string | null): CancelNote | null {
  if (reason === null || reason.trim() === '') return null;
  if (reason.startsWith(BUYER_REQUEST_PREFIX)) {
    return { kind: 'buyerRequest', text: reason.slice(BUYER_REQUEST_PREFIX.length).trim() };
  }
  if (reason.startsWith(SHOP_REFUSAL_PREFIX)) {
    return { kind: 'shopRefusal', text: reason.slice(SHOP_REFUSAL_PREFIX.length).trim() };
  }
  return { kind: 'plain', text: reason };
}
