import type { CertificationState, VendorCertificationRow } from './types';

/**
 * How close an OCOP certificate is to expiring.
 *
 * The three marks — 90, 60 and 30 days — are not a frontend invention: they are
 * Functional Spec 1.4 and US-1.4, and the API uses the outermost of them for
 * its own `certificationState` filter
 * (`apps/api/src/modules/products/vendor-catalog.constants.ts:26`). What the
 * screen adds is which of the three a given certificate has crossed, because a
 * banner that says "còn 89 ngày" and one that says "còn 12 ngày" ask for very
 * different speed.
 *
 * Why this matters more than it looks: `catalog_product_is_public` requires a
 * `VERIFIED`, current certificate with `expires_at` in the future, so the day a
 * certificate lapses the linked products drop off the storefront **while
 * `products.status` still reads `PUBLISHED`**. The wording that goes with an
 * expired certificate therefore has to say "đang bị ẩn", never "đã gỡ bán".
 */

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

/** The outermost warning mark; matches the API's `EXPIRING` filter. */
export const EXPIRY_WARNING_DAYS = 90;

export const EXPIRY_MILESTONES = [30, 60, 90] as const;
export type ExpiryMilestone = (typeof EXPIRY_MILESTONES)[number];

export interface CertificationExpiry {
  state: CertificationState;
  /** Negative once the certificate has lapsed. */
  daysRemaining: number;
  /** The tightest mark already crossed, or `null` while still comfortable. */
  milestone: ExpiryMilestone | null;
}

export function certificationExpiry(
  expiresAt: string,
  now: number = Date.now(),
): CertificationExpiry {
  const expiry = new Date(expiresAt).getTime();
  // `ceil`, not `round`: a certificate expiring in eleven hours has one day
  // left, not zero, and "còn 0 ngày" reads as already gone.
  const daysRemaining = Number.isNaN(expiry) ? 0 : Math.ceil((expiry - now) / MILLISECONDS_PER_DAY);

  if (daysRemaining <= 0) return { state: 'EXPIRED', daysRemaining, milestone: null };
  if (daysRemaining > EXPIRY_WARNING_DAYS) {
    return { state: 'VALID', daysRemaining, milestone: null };
  }

  const milestone = EXPIRY_MILESTONES.find((mark) => daysRemaining <= mark) ?? null;
  return { state: 'EXPIRING', daysRemaining, milestone };
}

export interface CertificationAlertSummary {
  /** The soonest certificate still inside the warning window, if any. */
  expiring: { row: VendorCertificationRow; expiry: CertificationExpiry } | null;
  /** Certificates already lapsed; their products are hidden, not withdrawn. */
  expiredCount: number;
}

/**
 * Only `VERIFIED`, current certificates count. A `PENDING` declaration has
 * never held a product on the storefront, so its expiry date cannot take one
 * off it either — warning about it would send a cooperative chasing a renewal
 * for a certificate the platform has not accepted yet.
 */
export function summariseCertifications(
  rows: readonly VendorCertificationRow[],
  now: number = Date.now(),
): CertificationAlertSummary {
  let expiring: CertificationAlertSummary['expiring'] = null;
  let expiredCount = 0;

  for (const row of rows) {
    if (!row.isCurrent || row.status !== 'VERIFIED') continue;
    const expiry = certificationExpiry(row.expiresAt, now);

    if (expiry.state === 'EXPIRED') {
      expiredCount += 1;
      continue;
    }
    if (expiry.state !== 'EXPIRING') continue;
    if (expiring === null || expiry.daysRemaining < expiring.expiry.daysRemaining) {
      expiring = { row, expiry };
    }
  }

  return { expiring, expiredCount };
}
