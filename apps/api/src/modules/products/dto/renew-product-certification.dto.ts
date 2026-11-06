import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * The papers of a renewal. The product is the old certificate's, never the
 * body's, so a shop cannot renew onto someone else's product. `starRating` is
 * optional: a renewal normally keeps the rating, but a re-grading is a real
 * outcome of a renewal round.
 */
export const RenewProductCertificationSchema = z
  .object({
    starRating: z
      .union([z.literal(3), z.literal(4), z.literal(5)])
      .optional()
      .describe('Hạng sao OCOP mới; bỏ trống thì giữ hạng cũ'),
    certificateNumber: z.string().trim().min(1).max(100),
    issuingAuthority: z.string().trim().min(1).max(255),
    issuedAt: z.coerce.date(),
    expiresAt: z.coerce.date(),
    documentAssetId: z.string().uuid(),
  })
  .strict()
  .refine((data) => data.expiresAt > data.issuedAt, {
    message: 'Ngày hết hạn chứng nhận phải sau ngày cấp',
    path: ['expiresAt'],
  });

export class RenewProductCertificationDto extends createZodDto(RenewProductCertificationSchema) {}
