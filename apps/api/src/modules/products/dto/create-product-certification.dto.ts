import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CreateProductCertificationSchema = z
  .object({
    starRating: z
      .union([z.literal(3), z.literal(4), z.literal(5)])
      .describe('Hạng sao OCOP: 3, 4 hoặc 5'),
    certificateNumber: z.string().trim().min(1).max(100),
    issuingAuthority: z.string().trim().min(1).max(255),
    issuedAt: z.coerce.date(),
    expiresAt: z.coerce.date(),
    documentAssetId: z.string().uuid(),
    isCurrent: z.literal(false).default(false),
  })
  .strict()
  .refine((data) => data.expiresAt > data.issuedAt, {
    message: 'Ngày hết hạn chứng nhận phải sau ngày cấp',
    path: ['expiresAt'],
  });

export class CreateProductCertificationDto extends createZodDto(CreateProductCertificationSchema) {}
