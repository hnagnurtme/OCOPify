import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateCartItemSchema = z
  .object({
    quantity: z.number().int().min(1).max(999).optional(),
    isSelected: z.boolean().optional(),
  })
  .refine((data) => data.quantity !== undefined || data.isSelected !== undefined, {
    message: 'Phải cung cấp ít nhất quantity hoặc isSelected để cập nhật',
  });

export class UpdateCartItemDto extends createZodDto(UpdateCartItemSchema) {}
