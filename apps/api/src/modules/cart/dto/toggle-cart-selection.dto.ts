import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ToggleCartSelectionSchema = z
  .object({
    scope: z.enum(['ALL', 'VENDOR'], {
      message: 'Scope phải là ALL (toàn bộ giỏ hàng) hoặc VENDOR (theo HTX)',
    }),
    vendorId: z.string().uuid().optional(),
    isSelected: z.boolean(),
  })
  .refine((data) => data.scope !== 'VENDOR' || Boolean(data.vendorId), {
    message: 'vendorId là bắt buộc khi scope là VENDOR',
  });

export class ToggleCartSelectionDto extends createZodDto(ToggleCartSelectionSchema) {}
