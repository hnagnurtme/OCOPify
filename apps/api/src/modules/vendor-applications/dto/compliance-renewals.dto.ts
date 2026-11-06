import { createZodDto } from 'nestjs-zod/dto';
import { z } from 'zod';

/** Statuses of an open renewal (migration 0039, Q49). */
export const RENEWAL_STATUSES = ['PENDING', 'NEED_INFO'] as const;

/** `NEW`: a first certificate of a product; `RENEWAL`: replaces an earlier one (DR-0055). */
export const RENEWAL_KIND_FILTERS = ['NEW', 'RENEWAL'] as const;

export const queryRenewalsSchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
    /** Both open statuses when absent. */
    status: z.enum(RENEWAL_STATUSES).optional(),
    /** Both kinds when absent. */
    kind: z.enum(RENEWAL_KIND_FILTERS).optional(),
  })
  .strict();

export class QueryRenewalsDto extends createZodDto(queryRenewalsSchema) {}

/**
 * "Lý do / ghi chú thẩm định" (Figma `504:50862`): required for "Yêu cầu bổ
 * sung" and "Từ chối", and what the gian hàng reads back.
 */
export const renewalDecisionSchema = z
  .object({
    note: z
      .string()
      .trim()
      .min(5, 'Lý do phải có ít nhất 5 ký tự')
      .max(1000, 'Lý do không được vượt quá 1000 ký tự'),
  })
  .strict();

export class RenewalDecisionDto extends createZodDto(renewalDecisionSchema) {}
