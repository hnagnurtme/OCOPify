import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const QueryProductReviewsSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  hasMedia: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export class QueryProductReviewsDto extends createZodDto(QueryProductReviewsSchema) {}
