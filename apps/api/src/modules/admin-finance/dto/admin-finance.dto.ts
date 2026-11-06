import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  DEFAULT_FLOW_DAYS,
  ESCROW_STATUSES,
  MAX_FLOW_DAYS,
  PAYOUT_STATUSES,
  REFUND_REASONS,
  REFUND_STATUSES,
} from '@/modules/admin-finance/admin-finance.constants.js';

/**
 * Read-only query surface of the finance desk (DR-0045). No write DTO exists
 * in this module: freezing escrow (Q50) and payout approval wait for Pha 3.
 *
 * `from`/`to` are full ISO instants; the client turns "this month" into a
 * window in `Asia/Ho_Chi_Minh` (same contract as `admin/dashboard`).
 */
const periodFields = {
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
};

const pageFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const searchField = z.string().trim().min(1).max(100).optional();

export const QueryFinanceSummarySchema = z.object(periodFields).strict();
export class QueryFinanceSummaryDto extends createZodDto(QueryFinanceSummarySchema) {}

export const QueryEscrowFlowSchema = z
  .object({
    days: z.coerce.number().int().min(1).max(MAX_FLOW_DAYS).default(DEFAULT_FLOW_DAYS),
  })
  .strict();
export class QueryEscrowFlowDto extends createZodDto(QueryEscrowFlowSchema) {}

export const QueryEscrowListSchema = z
  .object({
    q: searchField,
    escrowStatus: z.enum(ESCROW_STATUSES).optional(),
    payoutStatus: z.enum(PAYOUT_STATUSES).optional(),
    ...pageFields,
  })
  .strict();
export class QueryEscrowListDto extends createZodDto(QueryEscrowListSchema) {}

export const QueryFinanceRefundsSchema = z
  .object({
    q: searchField,
    reason: z.enum(REFUND_REASONS).optional(),
    status: z.enum(REFUND_STATUSES).optional(),
    ...pageFields,
  })
  .strict();
export class QueryFinanceRefundsDto extends createZodDto(QueryFinanceRefundsSchema) {}
