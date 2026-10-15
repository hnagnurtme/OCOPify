import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const UpdateProductVariantSchema = z
  .object({
    sku: z.string().trim().min(1).max(100).optional(),
    name: z.string().trim().min(1).max(255).optional(),
    priceMinor: z.number().int().min(0).max(9007199254740991).optional(),
    stockQuantity: z.number().int().min(0).optional(),
    isDefault: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export class UpdateProductVariantDto extends createZodDto(UpdateProductVariantSchema) {}
