import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const AddToCartSchema = z.object({
  variantId: z.string().uuid({ message: 'variantId phải là định dạng UUID hợp lệ' }),
  quantity: z
    .number()
    .int({ message: 'Số lượng phải là số nguyên' })
    .min(1, { message: 'Số lượng mua tối thiểu là 1' })
    .max(999, { message: 'Số lượng mua tối đa là 999' })
    .default(1),
  buyNow: z.boolean().optional().default(false),
});

export class AddToCartDto extends createZodDto(AddToCartSchema) {}
