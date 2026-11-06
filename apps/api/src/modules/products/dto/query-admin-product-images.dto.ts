import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const PRODUCT_IMAGE_REVIEW_STATUSES = ['PENDING', 'PUBLISHED', 'REJECTED'] as const;

/** The review queue of product photos (DR-0055 §2); `PENDING` is the queue itself. */
export const QueryAdminProductImagesSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(PRODUCT_IMAGE_REVIEW_STATUSES).default('PENDING'),
  })
  .strict();

export class QueryAdminProductImagesDto extends createZodDto(QueryAdminProductImagesSchema) {}
