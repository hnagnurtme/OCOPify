import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  CreateVendorVoucherSchema,
  UpdateVendorVoucherSchema,
  // eslint-disable-next-line boundaries/entry-point -- plan/09 §3.4 requires reusing the vendor voucher validation rules; the vendors barrel does not export them and vendors/index.ts belongs to another lane.
} from '@/modules/vendors/dto/vendor-voucher.dto.js';

import { MONTH_PATTERN, MONTH_PATTERN_MESSAGE } from './platform-voucher-budget.dto.js';

/**
 * Platform vouchers reuse the vendor voucher input schemas as they are
 * (plan/09 §3.4): every field means the same thing, and the validation rules
 * (code format, percentage ceiling, no cap on a fixed amount) are rule 12 §D2
 * material that must not drift between the two surfaces.
 *
 * `voucherScope` is deliberately not an input yet: plan/09 wants a DR before
 * the platform-only field is exposed, so new vouchers take the column default
 * `ORDER_DISCOUNT`.
 */
export class CreatePlatformVoucherDto extends createZodDto(CreateVendorVoucherSchema) {}

export class UpdatePlatformVoucherDto extends createZodDto(UpdateVendorVoucherSchema) {}

export const PLATFORM_VOUCHER_STATES = ['RUNNING', 'SCHEDULED', 'PAUSED', 'EXPIRED'] as const;

export type PlatformVoucherState = (typeof PLATFORM_VOUCHER_STATES)[number];

export const QueryPlatformVouchersSchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    state: z.enum(PLATFORM_VOUCHER_STATES).optional(),
    q: z.string().trim().max(100).optional(),
  })
  .strict();

export class QueryPlatformVouchersDto extends createZodDto(QueryPlatformVouchersSchema) {}

export const QueryPlatformVoucherStatsSchema = z
  .object({
    month: z.string().regex(MONTH_PATTERN, MONTH_PATTERN_MESSAGE).optional(),
  })
  .strict();

export class QueryPlatformVoucherStatsDto extends createZodDto(QueryPlatformVoucherStatsSchema) {}
