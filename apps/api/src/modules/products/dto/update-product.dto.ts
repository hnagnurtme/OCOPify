import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateProductSchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      .optional(),
    summary: z.string().trim().max(500).nullable().optional(),
    description: z.string().trim().max(10000).nullable().optional(),
    categoryId: z.string().uuid().optional(),
    originProvinceId: z.string().uuid().optional(),
    isFeatured: z.boolean().optional(),
    featuredSortOrder: z.number().int().min(0).optional(),
  })
  .strict();

export class UpdateProductDto extends createZodDto(UpdateProductSchema) {}
