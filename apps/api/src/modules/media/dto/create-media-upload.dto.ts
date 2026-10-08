import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateMediaUploadSchema = z
  .object({
    fileName: z.string().trim().min(1, 'Tên file không được để trống').max(255),
    mimeType: z
      .string()
      .trim()
      .regex(/^image\/(jpeg|png|webp)$/, {
        message: 'Chỉ chấp nhận định dạng ảnh: image/jpeg, image/png, image/webp',
      }),
    fileSizeBytes: z
      .number()
      .int()
      .positive('Kích thước file phải lớn hơn 0')
      .max(10 * 1024 * 1024, 'Kích thước tối đa là 10MB'),
    visibility: z.enum(['PUBLIC', 'PRIVATE']).default('PUBLIC'),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  })
  .strict();

export class CreateMediaUploadDto extends createZodDto(CreateMediaUploadSchema) {}
