import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { isValidMarkdownBody } from './create-story.dto.js';

export const UpdateStorySchema = z
  .object({
    title: z.string().trim().min(1).max(255).optional(),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        'Slug chỉ bao gồm chữ thường không dấu, số và dấu gạch nối',
      )
      .optional(),
    excerpt: z.string().trim().min(1).max(500).optional(),
    body: z
      .string()
      .trim()
      .min(1)
      .refine(isValidMarkdownBody, {
        message:
          'Nội dung chỉ hỗ trợ định dạng Markdown an toàn, không chứa mã HTML hoặc URI nguy hiểm',
      })
      .optional(),
    coverAssetId: z.string().uuid().optional(),
    vendorSlug: z.string().trim().min(1).nullable().optional(),
    provinceCode: z.string().trim().min(1).nullable().optional(),
    isFeatured: z.boolean().optional(),
    featuredSortOrder: z.number().int().min(0).optional(),
  })
  .strict();

export class UpdateStoryDto extends createZodDto(UpdateStorySchema) {}
