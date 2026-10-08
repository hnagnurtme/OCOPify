import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateVendorFeaturedSchema = z
  .object({
    isFeatured: z.boolean(),
    featuredSortOrder: z.number().int().min(0).default(0),
  })
  .strict();

export class UpdateVendorFeaturedDto extends createZodDto(UpdateVendorFeaturedSchema) {}
