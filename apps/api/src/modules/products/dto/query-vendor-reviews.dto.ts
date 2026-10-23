import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * "Chăm sóc khách hàng", tab one: the reviews of the shop's own products.
 *
 * `hasReply` is a tri-state on purpose — absent means "both" — because the
 * screen's default view is everything, and the useful filter is "những đánh
 * giá chưa trả lời".
 */
export const QueryVendorReviewsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    productId: z.string().uuid().optional(),
    hasReply: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
  })
  .strict();

export class QueryVendorReviewsDto extends createZodDto(QueryVendorReviewsSchema) {}

export const UpsertVendorReviewReplySchema = z
  .object({
    body: z.string().trim().min(1).max(2000),
  })
  .strict();

export class UpsertVendorReviewReplyDto extends createZodDto(UpsertVendorReviewReplySchema) {}
