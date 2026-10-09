import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateFlashSaleProductSchema = z
  .object({
    priceMinor: z.coerce
      .number()
      .int('Giá bán phải là số nguyên')
      .min(1, 'Giá khuyến mãi phải lớn hơn 0')
      .max(Number.MAX_SAFE_INTEGER, 'Giá vượt quá giới hạn an toàn')
      .optional(),
    sortOrder: z.coerce.number().int().min(0).optional(),
  })
  .strict();

export class UpdateFlashSaleProductDto extends createZodDto(UpdateFlashSaleProductSchema) {}
