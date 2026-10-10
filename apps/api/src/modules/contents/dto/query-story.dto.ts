import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const QueryStoriesSchema = z.object({
  isFeatured: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(3),
});

export class QueryStoriesDto extends createZodDto(QueryStoriesSchema) {}

export const QueryAdminStoriesSchema = z.object({
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  isFeatured: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export class QueryAdminStoriesDto extends createZodDto(QueryAdminStoriesSchema) {}
