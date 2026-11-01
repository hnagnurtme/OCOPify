import type { AdminReview, AdminReviewStats, RawAdminReview, RawAdminReviewStats } from './types';

/*
 * The one place a response enters the feature. Nullable columns arrive typed
 * `unknown`, so they are narrowed with a runtime check rather than a cast.
 */

function text(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function toAdminReview(raw: RawAdminReview): AdminReview {
  return {
    ...raw,
    reviewerAvatarUrl: text(raw.reviewerAvatarUrl),
    variantName: text(raw.variantName),
    vendorReply: text(raw.vendorReply),
    vendorReplyAt: text(raw.vendorReplyAt),
    moderationReason: text(raw.moderationReason),
    moderatedAt: text(raw.moderatedAt),
    moderatedByName: text(raw.moderatedByName),
  };
}

export function toAdminReviewStats(raw: RawAdminReviewStats): AdminReviewStats {
  return {
    ...raw,
    averageRating:
      typeof raw.averageRating === 'number' && Number.isFinite(raw.averageRating)
        ? raw.averageRating
        : null,
  };
}
