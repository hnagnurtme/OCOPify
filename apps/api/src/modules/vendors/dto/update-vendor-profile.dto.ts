import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateVendorProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    hotline: z.string().trim().max(20).nullable().optional(),
    logoAssetId: z.string().uuid().nullable().optional(),
    coverAssetId: z.string().uuid().nullable().optional(),
    provinceId: z.string().uuid().nullable().optional(),
  })
  .strict();

export class UpdateVendorProfileDto extends createZodDto(UpdateVendorProfileSchema) {}
