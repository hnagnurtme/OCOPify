import { VENDOR_TIME_ZONE } from './period';

const BPS_PER_UNIT = 10_000;

export function formatMoney(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amountMinor);
}

export function formatCompactMoney(language: string, amountMinor: number): string {
  return new Intl.NumberFormat(language, {
    style: 'currency',
    currency: 'VND',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amountMinor);
}

export function formatCount(language: string, value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

export function formatPercent(language: string, ratio: number): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 0,
  }).format(Math.min(Math.max(ratio, 0), 1));
}

export function formatRateBps(language: string, bps: number): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(bps / BPS_PER_UNIT);
}

export function formatRelativeChange(
  language: string,
  current: number,
  previous: number,
): string | null {
  if (previous <= 0) return null;
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format((current - previous) / previous);
}

export function formatStarScore(language: string, ratingBps: number): string {
  if (ratingBps <= 0) return '—';
  return new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(ratingBps / 100);
}

export function formatDateTime(language: string, iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime())
    ? iso
    : value.toLocaleString(language, {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: VENDOR_TIME_ZONE,
      });
}

export function formatDate(language: string, iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime())
    ? iso
    : value.toLocaleDateString(language, { timeZone: VENDOR_TIME_ZONE });
}

export function formatBucket(language: string, iso: string): string {
  const value = new Date(iso);
  return Number.isNaN(value.getTime())
    ? iso
    : value.toLocaleDateString(language, {
        day: '2-digit',
        month: '2-digit',
        timeZone: VENDOR_TIME_ZONE,
      });
}

export function share(part: number, whole: number): number {
  return whole <= 0 ? 0 : part / whole;
}
