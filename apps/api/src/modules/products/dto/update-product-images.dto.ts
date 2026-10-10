import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateProductImagesSchema = z
  .object({
    images: z
      .array(
        z
          .object({
            assetId: z.string().uuid(),
            altText: z.string().trim().max(255).optional(),
            sortOrder: z.number().int().min(0).default(0),
          })
          .strict(),
      )
      .min(1, 'Sản phẩm phải có ít nhất 1 hình ảnh')
      .max(30),
  })
  .strict();

export class UpdateProductImagesDto extends createZodDto(UpdateProductImagesSchema) {}
