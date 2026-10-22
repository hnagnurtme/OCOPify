/**
 * How long before `expires_at` a certificate reads as "Sắp hết hạn".
 *
 * Thirty days is long enough for a cooperative to file a renewal with the
 * issuing authority and short enough that the warning does not become
 * wallpaper (DR-0025 Q28). One constant, in the backend, because the same
 * number drives the badge and, later, the reminder notification — two copies
 * would be two screens telling two stories.
 */
export const CERTIFICATION_EXPIRY_WARNING_DAYS = 30;

export const CERTIFICATION_EXPIRY_WARNING_MS =
  CERTIFICATION_EXPIRY_WARNING_DAYS * 24 * 60 * 60 * 1000;
