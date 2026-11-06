import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  MAX_PAYOUT_APPROVAL_ITEMS,
  PAYOUT_BATCH_STATUSES,
} from '@/modules/admin-finance/admin-finance.constants.js';

/* Step 4c — "Đối soát & Chi trả" (Figma 287:10966, 287:14345, 287:14346, 504:51690). */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD');

export const QueryPayoutBatchesSchema = z
  .object({
    status: z.enum(PAYOUT_BATCH_STATUSES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export class QueryPayoutBatchesDto extends createZodDto(QueryPayoutBatchesSchema) {}

/**
 * A payout period: deliveries whose `delivered_at` falls on these calendar
 * days in `Asia/Ho_Chi_Minh`, both ends included.
 */
export const CreatePayoutBatchSchema = z
  .object({
    periodStart: isoDate,
    periodEnd: isoDate,
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export class CreatePayoutBatchDto extends createZodDto(CreatePayoutBatchSchema) {}

/**
 * One line ("đơn lẻ") or many ("hàng loạt"). `APPROVE` is "Xác nhận & Chuyển
 * tiền": approved lines are paid in the same transaction. `HOLD` parks lines
 * with a note.
 */
export const PayoutApprovalSchema = z
  .object({
    itemIds: z.array(z.string().uuid()).min(1).max(MAX_PAYOUT_APPROVAL_ITEMS),
    decision: z.enum(['APPROVE', 'HOLD']),
    note: z.string().trim().min(5).max(500).optional(),
  })
  .strict()
  .refine((value) => value.decision !== 'HOLD' || value.note !== undefined, {
    message: 'Tạm giữ cần ghi chú lý do',
    path: ['note'],
  });
export class PayoutApprovalDto extends createZodDto(PayoutApprovalSchema) {}

export const CancelPayoutBatchSchema = z
  .object({ note: z.string().trim().min(5).max(500) })
  .strict();
export class CancelPayoutBatchDto extends createZodDto(CancelPayoutBatchSchema) {}
