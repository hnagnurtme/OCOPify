import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { ADMIN_REVIEW_STATUSES } from './dto/query-admin-reviews.dto.js';
import { ProductReviewItemSchema } from './products.response.js';

/**
 * One review on `/admin/reviews`: what the storefront shows, plus where it
 * lives (product, shop), its status and the last moderation decision. The
 * list carries everything the detail panel needs, so there is no
 * `GET admin/reviews/:id` (plan/09 §3.6 lists one; the panel reads the
 * selected row instead, as `/admin/operations/certifications` does).
 */
export const AdminReviewItemSchema = ProductReviewItemSchema.extend({
  status: z.enum(ADMIN_REVIEW_STATUSES),
  moderationReason: z
    .union([z.string(), z.null()])
    .describe('Lý do của lần ẩn gần nhất; vẫn giữ sau khi hiện lại'),
  moderatedAt: z.union([z.string(), z.null()]),
  moderatedByName: z.union([z.string(), z.null()]),
  product: z.object({ id: z.string(), name: z.string(), slug: z.string() }),
  vendor: z.object({ id: z.string(), name: z.string(), slug: z.string() }),
  updatedAt: z.string(),
});

export const AdminReviewStatsSchema = z.object({
  totalCount: z.number().int(),
  hiddenCount: z.number().int(),
  hiddenLast7DaysCount: z.number().int(),
  newLast7DaysCount: z.number().int(),
  newWithMediaLast7DaysCount: z.number().int(),
  lowRatingLast7DaysCount: z
    .number()
    .int()
    .describe('Đánh giá 1–2 sao trong 7 ngày qua còn đang hiển thị'),
  averageRating: z
    .union([z.number(), z.null()])
    .describe('Điểm trung bình của các đánh giá đang hiển thị, một chữ số thập phân'),
});

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

export type AdminReviewItem = z.infer<typeof AdminReviewItemSchema>;
export type AdminReviewStats = z.infer<typeof AdminReviewStatsSchema>;

export interface AdminReviewPage {
  items: AdminReviewItem[];
  meta: z.infer<typeof PageMetaSchema>;
}

export class AdminReviewResponseDto extends createZodDto(
  z.object({ data: AdminReviewItemSchema }),
) {}

export class AdminReviewPageResponseDto extends createZodDto(
  z.object({ data: z.array(AdminReviewItemSchema), meta: PageMetaSchema }),
) {}

export class AdminReviewStatsResponseDto extends createZodDto(
  z.object({ data: AdminReviewStatsSchema }),
) {}
