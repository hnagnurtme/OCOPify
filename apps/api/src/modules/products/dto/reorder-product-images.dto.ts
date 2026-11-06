import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * The whole album, in the order the shop wants it. The first id is the cover.
 * It has to be exactly the product's current images; the service refuses a
 * partial list rather than guessing where the rest go.
 */
export const ReorderProductImagesSchema = z
  .object({
    imageIds: z
      .array(z.string().uuid())
      .min(1)
      .max(30)
      .refine((ids) => new Set(ids).size === ids.length, 'Danh sách ảnh có id trùng nhau'),
  })
  .strict();

export class ReorderProductImagesDto extends createZodDto(ReorderProductImagesSchema) {}
