import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  PRODUCT_VARIANT_PACKAGING_SHAPE,
  checkPackagingWeightOrder,
} from './product-variant-packaging.js';

export const CreateProductVariantSchema = z
  .object({
    sku: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(255),
    priceMinor: z.number().int().min(0).max(9007199254740991),
    stockQuantity: z.number().int().min(0).default(0),
    isDefault: z.boolean().default(false),
    isActive: z.boolean().default(true),
    ...PRODUCT_VARIANT_PACKAGING_SHAPE,
  })
  .strict()
  .superRefine(checkPackagingWeightOrder);

export class CreateProductVariantDto extends createZodDto(CreateProductVariantSchema) {}
