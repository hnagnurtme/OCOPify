import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { PAYOUT_BATCH_STATUSES, PAYOUT_ITEM_STATUSES } from './admin-finance.constants.js';

/* Step 4c responses — "Đối soát & Chi trả" (DR-0045 §7). Money is integer đồng. */

const PageMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  totalPages: z.number().int(),
});

const VendorRefSchema = z.object({ id: z.string(), name: z.string() });

export const PayoutBatchSchema = z.object({
  id: z.string(),
  batchCode: z.string(),
  /** Calendar days in `Asia/Ho_Chi_Minh`, both included. */
  periodStart: z.string(),
  periodEnd: z.string(),
  status: z.enum(PAYOUT_BATCH_STATUSES),
  itemCount: z.number().int(),
  totalNetMinor: z.number().int(),
  /** Net already transferred (items `PAID`). */
  paidNetMinor: z.number().int(),
  pendingItemCount: z.number().int(),
  currencyCode: z.string(),
  /** "Khoá số liệu": figures cannot change once set. */
  lockedAt: z.union([z.string(), z.null()]),
  approvedAt: z.union([z.string(), z.null()]),
  paidAt: z.union([z.string(), z.null()]),
  note: z.union([z.string(), z.null()]),
  createdAt: z.string(),
});

export const PayoutItemSchema = z.object({
  id: z.string(),
  vendor: VendorRefSchema,
  status: z.enum(PAYOUT_ITEM_STATUSES),
  orderCount: z.number().int(),
  grossAmountMinor: z.number().int(),
  commissionAmountMinor: z.number().int(),
  deductionAmountMinor: z.number().int(),
  netAmountMinor: z.number().int(),
  /** Q47: copied from the approved application when the batch was drawn up. */
  beneficiary: z.object({
    bankCode: z.union([z.string(), z.null()]),
    bankName: z.union([z.string(), z.null()]),
    /** Masked `••••1234`; the full number is only in the export file. */
    accountNumberMasked: z.union([z.string(), z.null()]),
    accountHolder: z.union([z.string(), z.null()]),
    isComplete: z.boolean(),
  }),
  paymentOrderCode: z.union([z.string(), z.null()]),
  approvedAt: z.union([z.string(), z.null()]),
  paidAt: z.union([z.string(), z.null()]),
  note: z.union([z.string(), z.null()]),
});

export const PayoutBatchDetailSchema = z.object({
  batch: PayoutBatchSchema,
  items: z.array(PayoutItemSchema),
});

/** "Sao kê" of one line, by sub-order (Figma 504:51690). */
export const PayoutStatementLineSchema = z.object({
  subOrderId: z.string(),
  subOrderCode: z.string(),
  orderCode: z.string(),
  deliveredAt: z.union([z.string(), z.null()]),
  /** `sub_order_value_minor`: goods after the shop's own voucher. */
  subOrderValueMinor: z.number().int(),
  /** Q56: the real rate of the sub-order, never a hard-coded percent. */
  commissionRateBps: z.number().int(),
  commissionAmountMinor: z.number().int(),
  netAmountMinor: z.number().int(),
});

export const PayoutStatementSchema = z.object({
  item: PayoutItemSchema,
  batch: PayoutBatchSchema,
  lines: z.array(PayoutStatementLineSchema),
});

/** A generated `.xlsx`, base64 in JSON: the contract only describes JSON. */
export const FinanceFileSchema = z.object({
  fileName: z.string(),
  mimeType: z.string(),
  contentBase64: z.string(),
  rowCount: z.number().int(),
});

export class PayoutBatchPageResponseDto extends createZodDto(
  z.object({ data: z.array(PayoutBatchSchema), meta: PageMetaSchema }),
) {}

export class PayoutBatchDetailResponseDto extends createZodDto(
  z.object({ data: PayoutBatchDetailSchema }),
) {}

export class PayoutStatementResponseDto extends createZodDto(
  z.object({ data: PayoutStatementSchema }),
) {}

export class FinanceFileResponseDto extends createZodDto(z.object({ data: FinanceFileSchema })) {}

export type PayoutBatchView = z.infer<typeof PayoutBatchSchema>;
export type PayoutItemView = z.infer<typeof PayoutItemSchema>;
export type PayoutBatchDetail = z.infer<typeof PayoutBatchDetailSchema>;
export type PayoutStatementLine = z.infer<typeof PayoutStatementLineSchema>;
export type PayoutStatement = z.infer<typeof PayoutStatementSchema>;
export type FinanceFile = z.infer<typeof FinanceFileSchema>;
