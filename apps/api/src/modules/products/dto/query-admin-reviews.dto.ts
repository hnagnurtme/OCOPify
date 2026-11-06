import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/** Q38: post-moderation, so a review is either public or hidden by an admin. */
export const ADMIN_REVIEW_STATUSES = ['APPROVED', 'HIDDEN'] as const;

export type AdminReviewStatus = (typeof ADMIN_REVIEW_STATUSES)[number];

/**
 * `/admin/reviews`, the list column (plan/09 §3.6). Absent `status` means
 * both: the default view is everything, newest first, and the screen narrows
 * from there.
 */
export const QueryAdminReviewsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(ADMIN_REVIEW_STATUSES).optional(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    vendorId: z.string().uuid().optional(),
    /** Matches the review text, the reviewer's name, the product or the shop. */
    q: z.string().trim().max(100).optional(),
  })
  .strict();

export class QueryAdminReviewsDto extends createZodDto(QueryAdminReviewsSchema) {}

/** Same ceiling as the refusal note on the other admin queues. */
export const MAX_REVIEW_HIDING_REASON_LENGTH = 1000;

/**
 * Hiding needs a reason (Q38, and `ck_product_reviews_hidden_reason` in
 * 0034): the CHECK is the last net, this is the 400 a client sees first.
 */
export const HideAdminReviewSchema = z
  .object({
    reason: z.string().trim().min(1).max(MAX_REVIEW_HIDING_REASON_LENGTH),
  })
  .strict();

export class HideAdminReviewDto extends createZodDto(HideAdminReviewSchema) {}
