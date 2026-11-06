import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const RefundReasonEnum = z.enum([
  'USER_CANCEL',
  'VENDOR_REJECT',
  'SLA_TIMEOUT',
  'LATE_IPN_NO_STOCK',
  'DISPUTE_WON',
  'PERISHABLE_DAMAGED',
  'GOODS_RETURNED',
  'QUALITY_DISPUTE',
]);

/**
 * What the customer complains about (`disputes.reason_code`, DR-0047). Only
 * read for `QUALITY_DISPUTE` / `DISPUTE_WON`. Customer-chosen, so it never
 * skips the Q52 quota; `NEAR_EXPIRY` goes to an officer. Optional so existing clients keep working (DR-0046 §6).
 */
export const DisputeReasonCodeEnum = z.enum([
  'QUALITY_ISSUE',
  'DAMAGED',
  'WRONG_ITEM',
  'MISSING_ITEM',
  'NEAR_EXPIRY',
  'OTHER',
]);

export const RefundDestinationEnum = z.enum([
  'ORIGINAL_PAYMENT',
  'BANK_ACCOUNT',
  'PLATFORM_VOUCHER',
]);

export const BankAccountInputSchema = z.object({
  bankCode: z.string().trim().min(2),
  bankName: z.string().trim().min(2),
  accountNumber: z.string().trim().min(6).max(30),
  accountHolderName: z.string().trim().min(2).max(100),
  saveForFuture: z.boolean().optional().default(true),
});

export const RequestRefundSchema = z.object({
  subOrderId: z.string().uuid(),
  reason: RefundReasonEnum,
  isReturnRequired: z.boolean().default(false),
  refundDestinationType: RefundDestinationEnum.default('BANK_ACCOUNT'),
  bankAccount: BankAccountInputSchema.optional(),
  description: z.string().trim().min(5).max(1000),
  evidenceImages: z.array(z.string().url()).optional(),
  disputeReasonCode: DisputeReasonCodeEnum.optional(),
});

export class RequestRefundDto extends createZodDto(RequestRefundSchema) {}

export const ResolveDisputeSchema = z.object({
  approved: z.boolean(),
  notes: z.string().trim().max(1000).optional(),
});

export class ResolveDisputeDto extends createZodDto(ResolveDisputeSchema) {}
