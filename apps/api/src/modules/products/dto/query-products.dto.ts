import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const QueryProductsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  categorySlug: z.string().trim().optional(),
  regionCode: z.string().trim().optional(),
  provinceCode: z.string().trim().optional(),
  ocopStarRating: z
    .enum(['3', '4', '5'])
    .transform((val) => Number(val) as 3 | 4 | 5)
    .optional(),
  isFeatured: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  minPriceMinor: z.coerce.number().int().min(0).optional(),
  maxPriceMinor: z.coerce.number().int().min(0).optional(),
  sortBy: z.enum(['publishedAt', 'price', 'featuredOrder']).default('publishedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export class QueryProductsDto extends createZodDto(QueryProductsSchema) {}

export const QueryAdminProductsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  vendorId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  isFeatured: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
});

export class QueryAdminProductsDto extends createZodDto(QueryAdminProductsSchema) {}
