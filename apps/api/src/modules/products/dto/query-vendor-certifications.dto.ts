import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { VENDOR_CERTIFICATION_STATES } from './query-vendor-products.dto.js';

/**
 * Feeds the expiry banner at the top of `/vendor/products`
 * (plan/02-vendor-catalog.md §5.1). Scoped to the shop in the session, so
 * there is no `vendorId` here either.
 */
export const QueryVendorCertificationsSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    productId: z.string().uuid().optional(),
    status: z.enum(['PENDING', 'VERIFIED', 'REVOKED']).optional(),
    state: z.enum(VENDOR_CERTIFICATION_STATES).optional(),
    isCurrent: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    // Ascending by default: the one about to expire is the one worth showing.
    sortBy: z.enum(['expiresAt', 'createdAt']).default('expiresAt'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  })
  .strict();

export class QueryVendorCertificationsDto extends createZodDto(QueryVendorCertificationsSchema) {}
