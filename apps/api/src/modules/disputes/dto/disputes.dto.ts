import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import {
  DISPUTE_DECISIONS,
  DISPUTE_STATUSES,
  RTO_STATUSES,
  RTO_VERDICTS,
} from '@/modules/disputes/disputes.constants.js';

/**
 * Dispute cases, oldest first. `q` matches the sub-order code; `status`
 * defaults to the queue still waiting for a verdict (`PENDING`).
 */
export const QueryDisputeCasesSchema = z
  .object({
    q: z.string().trim().min(1).max(100).optional(),
    status: z.enum(DISPUTE_STATUSES).default('PENDING'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export class QueryDisputeCasesDto extends createZodDto(QueryDisputeCasesSchema) {}

/**
 * One of the three Figma buttons. "Từ chối Khiếu nại" needs a reason the
 * customer will read; the two approvals take an optional note.
 */
export const DisputeDecisionSchema = z
  .object({
    decision: z.enum(DISPUTE_DECISIONS),
    notes: z.string().trim().min(1).max(1000).optional(),
    /**
     * Spec 7.1 / DR-0057 B8: approve less than claimed. Only with
     * `APPROVE_CUSTOMER_DISPOSES` (the buyer keeps the goods); omitted, the
     * whole claim is refunded.
     */
    approvedAmountMinor: z.number().int().positive().optional(),
  })
  .strict()
  .refine((value) => value.decision !== 'REJECT' || (value.notes ?? '').length >= 5, {
    message: 'Từ chối khiếu nại cần lý do ít nhất 5 ký tự',
    path: ['notes'],
  })
  .refine(
    (value) =>
      value.approvedAmountMinor === undefined || value.decision === 'APPROVE_CUSTOMER_DISPOSES',
    {
      message: 'Chỉ duyệt hoàn một phần được khi khách giữ lại hàng',
      path: ['approvedAmountMinor'],
    },
  );
export class DisputeDecisionDto extends createZodDto(DisputeDecisionSchema) {}

/** Return shipments to assess. `q` matches the tracking code ("Mã vận đơn..."). */
export const QueryRtoAssessmentsSchema = z
  .object({
    q: z.string().trim().min(1).max(100).optional(),
    status: z.enum(RTO_STATUSES).default('PENDING'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();
export class QueryRtoAssessmentsDto extends createZodDto(QueryRtoAssessmentsSchema) {}

/** "Lỗi do Khách hàng" or "Fake RTO (Lỗi Bưu tá)" (Figma `399:20051`). */
export const RtoAssessmentDecisionSchema = z
  .object({
    verdict: z.enum(RTO_VERDICTS),
    note: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();
export class RtoAssessmentDecisionDto extends createZodDto(RtoAssessmentDecisionSchema) {}
