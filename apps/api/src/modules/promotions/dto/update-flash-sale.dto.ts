import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateFlashSaleSchema = z
  .object({
    name: z.string().trim().min(1, 'Tên chiến dịch không được để trống').max(255).optional(),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        'Slug chỉ bao gồm chữ cái thường không dấu, số và dấu gạch nối',
      )
      .optional(),
    startsAt: z.coerce.date().optional(),
    endsAt: z.coerce.date().optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.startsAt !== undefined && data.endsAt !== undefined) {
        return data.endsAt > data.startsAt;
      }
      return true;
    },
    {
      message: 'Thời gian kết thúc phải sau thời gian bắt đầu',
      path: ['endsAt'],
    },
  );

export class UpdateFlashSaleDto extends createZodDto(UpdateFlashSaleSchema) {}
