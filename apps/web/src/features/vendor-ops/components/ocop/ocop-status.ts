import type { BadgeTone } from '@/shared/ui';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The 30-day line is the server's (`CERTIFICATION_EXPIRY_WARNING_DAYS`), so the row and the counter agree. */
export const RENEW_WITHIN_DAYS = 30;
export const WARN_WITHIN_DAYS = 90;

export type OcopStatusKey = 'valid' | 'warning90' | 'renew' | 'expired';

/** Whole days left; zero or negative once the certificate has lapsed. */
export function daysUntil(expiresAtIso: string, now: Date): number {
  return Math.ceil((new Date(expiresAtIso).getTime() - now.getTime()) / DAY_MS);
}

export function statusFor(daysLeft: number): OcopStatusKey {
  if (daysLeft <= 0) return 'expired';
  if (daysLeft <= RENEW_WITHIN_DAYS) return 'renew';
  if (daysLeft <= WARN_WITHIN_DAYS) return 'warning90';
  return 'valid';
}

export const STATUS_TONE: Record<OcopStatusKey, BadgeTone> = {
  valid: 'success',
  warning90: 'warning',
  renew: 'warning',
  expired: 'danger',
};
