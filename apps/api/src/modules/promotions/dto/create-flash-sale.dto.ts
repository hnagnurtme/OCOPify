import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateFlashSaleSchema = z
  .object({
    name: z.string().trim().min(1, 'Tên chiến dịch không được để trống').max(255),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .regex(
        /^[a-z0-9]+(-[a-z0-9]+)*$/,
        'Slug chỉ bao gồm chữ cái thường không dấu, số và dấu gạch nối',
      ),
    startsAt: z.coerce.date().describe('Thời điểm bắt đầu chiến dịch (UTC)'),
    endsAt: z.coerce.date().describe('Thời điểm kết thúc chiến dịch (UTC)'),
  })
  .strict()
  .refine((data) => data.endsAt > data.startsAt, {
    message: 'Thời gian kết thúc phải sau thời gian bắt đầu',
    path: ['endsAt'],
  });

export class CreateFlashSaleDto extends createZodDto(CreateFlashSaleSchema) {}
