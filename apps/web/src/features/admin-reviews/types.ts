import type { components, operations } from '@repo/api-contract';

/*
 * Every shape starts at the generated contract. `openapi-typescript` renders a
 * nullable column as `T | unknown`, which collapses to `unknown`, so the
 * nullable fields are restated as `T | null` and narrowed once in
 * `normalize.ts` rather than cast at every read site.
 */

export type RawAdminReview = components['schemas']['AdminReviewResponseDto']['data'];
type RawListMeta = components['schemas']['AdminReviewPageResponseDto']['meta'];
export type RawAdminReviewStats = components['schemas']['AdminReviewStatsResponseDto']['data'];

export type AdminReviewStatus = RawAdminReview['status'];

/** Q38: post-moderation, so a review is either public or hidden. */
export const ADMIN_REVIEW_STATUSES = [
  'APPROVED',
  'HIDDEN',
] as const satisfies readonly AdminReviewStatus[];

export function toAdminReviewStatus(value: string | null): AdminReviewStatus | undefined {
  return ADMIN_REVIEW_STATUSES.find((status) => status === value);
}

export const REVIEW_RATINGS = [5, 4, 3, 2, 1] as const;

export function toReviewRating(value: string | null): number | undefined {
  const rating = Number(value);
  return REVIEW_RATINGS.find((candidate) => candidate === rating);
}

type NullableField =
  | 'reviewerAvatarUrl'
  | 'variantName'
  | 'vendorReply'
  | 'vendorReplyAt'
  | 'moderationReason'
  | 'moderatedAt'
  | 'moderatedByName';

export interface AdminReview extends Omit<RawAdminReview, NullableField> {
  reviewerAvatarUrl: string | null;
  variantName: string | null;
  vendorReply: string | null;
  vendorReplyAt: string | null;
  moderationReason: string | null;
  moderatedAt: string | null;
  moderatedByName: string | null;
}

export interface AdminReviewList {
  items: AdminReview[];
  meta: RawListMeta;
}

export interface AdminReviewStats extends Omit<RawAdminReviewStats, 'averageRating'> {
  averageRating: number | null;
}

/** The query the list endpoint accepts, straight from the contract. */
export type AdminReviewListParams = NonNullable<
  operations['AdminReviewsController_list_v1']['parameters']['query']
>;

export interface AdminReviewFilter {
  status?: AdminReviewStatus | undefined;
  rating?: number | undefined;
  vendorId?: string | undefined;
  q?: string | undefined;
}

export interface AdminReviewQuery extends AdminReviewFilter {
  page: number;
  limit: number;
}

export type HideAdminReviewBody = components['schemas']['HideAdminReviewDto'];
