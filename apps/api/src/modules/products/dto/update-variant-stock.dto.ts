import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * The hot path of the vendor catalogue: one cell edited in the stock table is
 * one request (DR-0012 Q14 — no batch endpoint in v1). Deliberately narrower
 * than `UpdateProductVariantDto`, because this is the one write a cooperative
 * performs daily from a phone and it must not be able to change a price by
 * accident.
 */
export const UpdateVariantStockSchema = z
  .object({
    stockQuantity: z.number().int().min(0).max(2_147_483_647),
    isActive: z.boolean().optional(),
  })
  .strict();

export class UpdateVariantStockDto extends createZodDto(UpdateVariantStockSchema) {}
