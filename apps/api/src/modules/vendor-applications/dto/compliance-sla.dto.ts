import { createZodDto } from 'nestjs-zod/dto';
import { z } from 'zod';

/** Column "Mức độ" of Figma `504:50363` (migration 0038). */
export const SLA_SEVERITIES = ['NORMAL', 'HIGH', 'CRITICAL'] as const;

/** "Tạm giữ" / "Chờ đối chiếu" (migration 0038). */
export const SLA_HOLD_STATUSES = ['ON_HOLD', 'AWAITING_CROSSCHECK'] as const;

/**
 * Bands of "Quá hạn" — hours past `review_due_at`. Figma shows one preset
 * ("Quá hạn: 24–72 giờ"); three bands cover the backlog without a gap.
 */
export const SLA_OVERDUE_BANDS = ['UNDER_24H', 'FROM_24H_TO_72H', 'OVER_72H'] as const;
export type SlaOverdueBand = (typeof SLA_OVERDUE_BANDS)[number];

export const SLA_ESCALATION_FILTERS = ['ESCALATED', 'NOT_ESCALATED'] as const;

export const querySlaBacklogSchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
    severity: z.enum(SLA_SEVERITIES).optional(),
    overdue: z.enum(SLA_OVERDUE_BANDS).optional(),
    /** "Tất cả chuyên viên" when absent. `UNASSIGNED` asks for the rows nobody holds. */
    reviewerId: z.union([z.string().uuid(), z.literal('UNASSIGNED')]).optional(),
    escalation: z.enum(SLA_ESCALATION_FILTERS).optional(),
  })
  .strict();

export class QuerySlaBacklogDto extends createZodDto(querySlaBacklogSchema) {}

/** How many hồ sơ one "Leo thang đã chọn" may carry: one page of the table at most. */
export const MAX_ESCALATION_BATCH = 100;

export const escalateApplicationsSchema = z
  .object({
    applicationIds: z
      .array(z.string().uuid())
      .min(1, 'Chọn ít nhất một hồ sơ để leo thang')
      .max(MAX_ESCALATION_BATCH, `Mỗi lần leo thang tối đa ${String(MAX_ESCALATION_BATCH)} hồ sơ`),
  })
  .strict();

export class EscalateApplicationsDto extends createZodDto(escalateApplicationsSchema) {}

/**
 * Triage of one hồ sơ: who holds it, how bad it is, whether it is parked.
 * Every field optional; `null` clears the reviewer or the hold. An empty body
 * changes nothing and answers with the row as it is.
 */
export const triageApplicationSchema = z
  .object({
    assignedReviewerId: z.string().uuid().nullable().optional(),
    severity: z.enum(SLA_SEVERITIES).optional(),
    reviewHoldStatus: z.enum(SLA_HOLD_STATUSES).nullable().optional(),
  })
  .strict();

export class TriageApplicationDto extends createZodDto(triageApplicationSchema) {}
