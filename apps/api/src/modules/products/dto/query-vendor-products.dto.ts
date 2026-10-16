import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { PRODUCT_STATUSES } from '@repo/shared-types';

/**
 * The columns the vendor catalogue may be sorted by (plan/02-vendor-catalog.md
 * §6). The list is closed on purpose: `DataTableColumn.sortable` on the
 * frontend points straight at these names, and a column the repository cannot
 * translate into SQL would be a 422 at runtime instead of a type error.
 *
 * `stockQuantity` and `priceMinor` are aggregates over the product's variants,
 * not columns on `products` — see `ProductsRepository.findAllForVendor`.
 */
export const VENDOR_PRODUCT_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'name',
  'stockQuantity',
  'priceMinor',
] as const;

export type VendorProductSortField = (typeof VENDOR_PRODUCT_SORT_FIELDS)[number];

export const VENDOR_CERTIFICATION_STATES = ['VALID', 'EXPIRING', 'EXPIRED'] as const;

export const VENDOR_STOCK_STATES = ['IN_STOCK', 'LOW', 'OUT'] as const;

/**
 * No `vendorId` and no `vendorSlug`: the shop comes from the session
 * (`AuthContext.activeVendorId`), which `JwtAuthGuard` resolved from the
 * database after checking membership. Accepting one from the query string
 * would open a cross-vendor read at the application layer even while RLS
 * refuses the rows (docs/rules/02-backend-nestjs.md E3).
 */
export const QueryVendorProductsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    status: z.enum(PRODUCT_STATUSES).optional(),
    categoryId: z.string().uuid().optional(),
    certificationState: z.enum(VENDOR_CERTIFICATION_STATES).optional(),
    stockState: z.enum(VENDOR_STOCK_STATES).optional(),
    sortBy: z.enum(VENDOR_PRODUCT_SORT_FIELDS).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export class QueryVendorProductsDto extends createZodDto(QueryVendorProductsSchema) {}
