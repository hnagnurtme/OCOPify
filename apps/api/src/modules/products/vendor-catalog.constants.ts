/**
 * Thresholds the vendor catalogue surface reads. Both are stated once, here,
 * because the list query filters on them and the three counters at the top of
 * the screen are computed from them — two copies would drift and the screen
 * would disagree with its own filter.
 */

/**
 * A SKU with this many units or fewer counts as "sắp hết hàng".
 *
 * Five, because the Figma mock-up (`497:41783`) shows `05 Sắp hết hàng` beside
 * `48 SKU đang bán`, i.e. the warning is meant to fire for a handful of SKUs
 * out of dozens, not for a third of the catalogue. Nothing in
 * `docs/business-docs/` fixes a number, so this is a display threshold, not a
 * business rule: moving it changes which rows are highlighted and nothing else.
 */
export const LOW_STOCK_THRESHOLD = 5;

/**
 * A current OCOP certificate inside this window counts as `EXPIRING`.
 *
 * Ninety days is the outermost of the three warning marks Functional Spec 1.4
 * and US-1.4 define (90 / 60 / 30), so it is the point at which a certificate
 * stops being simply `VALID`. The frontend derives which of the three marks to
 * show from `expiresAt`; the API only has to answer the coarse filter.
 */
export const CERTIFICATION_EXPIRY_WARNING_DAYS = 90;
