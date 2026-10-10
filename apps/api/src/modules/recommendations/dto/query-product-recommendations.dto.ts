import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  DEFAULT_LIMIT,
  DEFAULT_PAGE,
  MAX_LIMIT,
} from '@/modules/recommendations/recommendation.constants.js';

export const QueryProductRecommendationsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
    limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
    recommendationId: z
      .string()
      .uuid({ message: 'recommendationId phải là định dạng UUID' })
      .optional(),
    ocopStarRating: z
      .enum(['3', '4', '5'])
      .transform((val) => Number(val) as 3 | 4 | 5)
      .optional(),
  })
  .strict();

export class QueryProductRecommendationsDto extends createZodDto(
  QueryProductRecommendationsSchema,
) {}
