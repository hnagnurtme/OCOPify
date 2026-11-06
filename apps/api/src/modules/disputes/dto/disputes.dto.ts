import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { DISPUTE_DECISIONS } from '@/modules/disputes/disputes.constants.js';

/** Open dispute cases, newest first. `q` matches the sub-order code. */
export const QueryDisputeCasesSchema = z
  .object({
    q: z.string().trim().min(1).max(100).optional(),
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
  })
  .strict()
  .refine((value) => value.decision !== 'REJECT' || (value.notes ?? '').length >= 5, {
    message: 'Từ chối khiếu nại cần lý do ít nhất 5 ký tự',
    path: ['notes'],
  });
export class DisputeDecisionDto extends createZodDto(DisputeDecisionSchema) {}
