import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateProductCertificationSchema = z.object({
  certificateNumber: z.string().trim().min(1).max(100).optional(),
  issuingAuthority: z.string().trim().min(1).max(255).optional(),
  isCurrent: z.boolean().optional(),
});

export class UpdateProductCertificationDto extends createZodDto(UpdateProductCertificationSchema) {}
