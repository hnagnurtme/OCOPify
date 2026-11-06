/**
 * The formats both pages repeat. Rates cross the wire as basis points (plan/09
 * §3 "Quy ước chung"), so the one division by 10 000 lives here.
 */

export const BPS_PER_UNIT = 10_000;

/** Calendar dates on this surface are read in Vietnam time (DR-0041). */
const ADMIN_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export function formatRateBps(language: string, bps: number): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(bps / BPS_PER_UNIT);
}

/** A threshold reads "5%", not "5,0%": it is a rule, not a measurement. */
export function formatThresholdBps(language: string, bps: number): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(bps / BPS_PER_UNIT);
}

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

/** `dd/mm/yyyy`, whatever zone the browser is in. */
export function formatDate(language: string, iso: string): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return iso;
  return value.toLocaleDateString(language, {
    timeZone: ADMIN_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * `HH:mm dd/mm/yyyy` in Vietnam time. The lift floor of a suspension falls at
 * the minute it was opened, so a date alone would leave a whole day in which
 * the button is off while the label says "today".
 */
export function formatDateTime(language: string, iso: string): string {
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return iso;
  return value.toLocaleString(language, {
    timeZone: ADMIN_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** `YYYYMMDD` of today in Vietnam time, for the export's file name. */
export function compactDate(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ADMIN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}${pick('month')}${pick('day')}`;
}
