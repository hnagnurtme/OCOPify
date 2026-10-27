import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * The statuses a sub-order can hold, restated from `ck_sub_orders_status`
 * (`schema/sub-orders.ts`). Restated rather than imported because a query
 * parameter is part of the HTTP contract: a column gaining a value must be a
 * deliberate API change, not an automatic one.
 */
export const VendorOrderStatusEnum = z.enum([
  'PENDING_PAYMENT',
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PACKING',
  'SHIPPING',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
  'DISPUTED',
  'RETURNED',
]);

/**
 * "Quản lý đơn hàng", the list behind `Filters-Box` (Figma `214:6465`).
 *
 * No `vendorId`: the shop comes from the JWT through `@CurrentUser()`, never
 * from the request (rule 06 §B2, enforced by a CI grep over `*.dto.ts`).
 *
 * `from`/`to` bound `created_at`. They are plain ISO date-times rather than a
 * named period so that the screen, and later the dashboard, can ask the same
 * endpoint for any window without the server growing a vocabulary of periods.
 */
export const QueryVendorOrdersSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: VendorOrderStatusEnum.optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
    /** Matches the sub-order code; the buyer's name is not the shop's to search. */
    search: z.string().trim().min(1).max(64).optional(),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export class QueryVendorOrdersDto extends createZodDto(QueryVendorOrdersSchema) {}
