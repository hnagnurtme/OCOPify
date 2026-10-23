import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { PRODUCT_STATUSES } from '@repo/shared-types';

import { VENDOR_PRODUCT_SORT_FIELDS } from './query-vendor-products.dto.js';

/**
 * The columns the platform's review queue may be sorted by (DR-0016).
 *
 * Deliberately the *same* list object as the vendor surface rather than a
 * second copy: `ProductsRepository.SORT_TARGETS` translates exactly these five
 * names into SQL, and a list that drifted would turn a sortable column into a
 * runtime lookup of `undefined`.
 */
export const ADMIN_PRODUCT_SORT_FIELDS = VENDOR_PRODUCT_SORT_FIELDS;

export const QueryProductsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    categorySlug: z.string().trim().optional(),
    regionCode: z.string().trim().optional(),
    provinceCode: z.string().trim().optional(),
    provinceCodes: z
      .union([z.string(), z.array(z.string())])
      .transform((val) =>
        (Array.isArray(val) ? val.flatMap((s) => s.split(',')) : val.split(','))
          .map((s) => s.trim())
          .filter(Boolean),
      )
      .optional(),
    ocopStarRating: z
      .enum(['3', '4', '5'])
      .transform((val) => Number(val) as 3 | 4 | 5)
      .optional(),
    ocopStarRatings: z
      .union([z.string(), z.array(z.string())])
      .transform((val) => {
        const arr = Array.isArray(val) ? val.flatMap((s) => s.split(',')) : val.split(',');
        return arr
          .map((s) => Number(s.trim()))
          .filter((n): n is 3 | 4 | 5 => [3, 4, 5].includes(n));
      })
      .optional(),
    isFeatured: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true')
      .optional(),
    minPriceMinor: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
    maxPriceMinor: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
    sortBy: z
      .enum(['publishedAt', 'price', 'featuredOrder', 'ocopRating', 'ratingAverage', 'soldCount'])
      .default('publishedAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict()
  .refine(
    (value) =>
      value.minPriceMinor === undefined ||
      value.maxPriceMinor === undefined ||
      value.minPriceMinor <= value.maxPriceMinor,
    {
      message: 'maxPriceMinor phải lớn hơn hoặc bằng minPriceMinor',
      path: ['maxPriceMinor'],
    },
  );

export class QueryProductsDto extends createZodDto(QueryProductsSchema) {}

export const QueryAdminProductsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    vendorSlug: z.string().trim().max(255).optional(),
    categoryId: z.string().uuid().optional(),
    status: z.enum(PRODUCT_STATUSES).optional(),
    isFeatured: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true')
      .optional(),
    sortBy: z.enum(ADMIN_PRODUCT_SORT_FIELDS).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export class QueryAdminProductsDto extends createZodDto(QueryAdminProductsSchema) {}
