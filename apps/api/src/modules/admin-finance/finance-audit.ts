import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/index.js';

export interface FinanceAuditInput {
  /** `null` when the system acted on its own (a scheduled job). */
  actorId: string | null;
  vendorId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
}

/**
 * Every write of the finance desk leaves one `audit_logs` row in the same
 * transaction (rule 07 §E4, Q50 "kèm lý do và audit"). Never carries a CCCD
 * or a full account number.
 */
export async function insertFinanceAudit(tx: Tx, input: FinanceAuditInput): Promise<void> {
  await tx.insert(auditLogs).values({
    actorId: input.actorId,
    vendorId: input.vendorId,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    beforeState: input.beforeState ?? null,
    afterState: input.afterState ?? null,
  });
}

/** `••••1234`: enough for a human to match a transfer, not enough to reuse. */
export function maskAccount(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.replace(/\s+/g, '');
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}
