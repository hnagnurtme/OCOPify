import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
        message: 'Slug phải ở dạng kebab-case',
      })
      .optional(),
    parentId: z.string().uuid().nullable().optional(),
    imageAssetId: z.string().uuid().nullable().optional(),
    sortOrder: z.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export class UpdateCategoryDto extends createZodDto(UpdateCategorySchema) {}
