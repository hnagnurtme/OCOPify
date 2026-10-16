import { createZodDto } from 'nestjs-zod';

import { UpdateProductSchema } from './update-product.dto.js';

/**
 * `isFeatured` and `featuredSortOrder` are the platform's home-page editing
 * tools, so they are dropped here: letting them through would let a
 * cooperative promote itself onto the front page. The table-level guard says
 * the same thing (`trg_products_vendor_status_guard` raises on either column),
 * but a 422 naming the field beats a 403 from a trigger
 * (plan/02-vendor-catalog.md §5.5).
 */
export const UpdateVendorProductSchema = UpdateProductSchema.omit({
  isFeatured: true,
  featuredSortOrder: true,
});

export class UpdateVendorProductDto extends createZodDto(UpdateVendorProductSchema) {}
