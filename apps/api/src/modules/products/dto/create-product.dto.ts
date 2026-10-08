import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateProductSchema = z
  .object({
    name: z.string().trim().min(1).max(255),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        'Slug chỉ bao gồm chữ thường không dấu, số và dấu gạch nối',
      ),
    summary: z.string().trim().max(500).optional(),
    description: z.string().trim().max(10000).optional(),
    categoryId: z.string().uuid(),
    originProvinceId: z.string().uuid(),
  })
  .strict();

export class CreateProductDto extends createZodDto(CreateProductSchema) {}
