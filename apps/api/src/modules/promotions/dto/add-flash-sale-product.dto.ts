import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const AddFlashSaleProductSchema = z
  .object({
    variantId: z.string().uuid('variantId phải là định dạng UUID hợp lệ'),
    priceMinor: z.coerce
      .number()
      .int('Giá bán phải là số nguyên')
      .min(1, 'Giá khuyến mãi phải lớn hơn 0')
      .max(Number.MAX_SAFE_INTEGER, 'Giá vượt quá giới hạn an toàn'),
    currencyCode: z.literal('VND').default('VND'),
    sortOrder: z.coerce.number().int().min(0).default(0),
  })
  .strict();

export class AddFlashSaleProductDto extends createZodDto(AddFlashSaleProductSchema) {}
