import { Inject, Injectable } from '@nestjs/common';

import type {
  VendorApplicationReviewHoldStatus,
  VendorApplicationSeverity,
} from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  AWAITING_REVIEW,
  ComplianceSlaRepository,
  type ComplianceReviewerRow,
  type SlaBacklogRow,
} from './compliance-sla.repository.js';
import type { QuerySlaBacklogDto, TriageApplicationDto } from './dto/compliance-sla.dto.js';
import {
  ApplicationNotAwaitingReviewError,
  EscalationTargetMissingError,
  InvalidComplianceReviewerError,
  VendorApplicationNotFoundError,
} from './errors/index.js';

const MS_PER_MINUTE = 60 * 1000;

/**
 * "Leo thang lúc 17:00" in Vietnam time. Asia/Ho_Chi_Minh is UTC+7 all year
 * (no daylight saving), so 17:00 there is 10:00 UTC.
 */
export const ESCALATION_HOUR_UTC = 10;

/** How many hồ sơ one scheduled run escalates; the next run takes the rest. */
export const AUTO_ESCALATION_BATCH = 200;

export interface SlaBacklogItem {
  id: string;
  legalName: string;
  status: string;
  submittedAt: string | null;
  reviewDueAt: string;
  overdueMinutes: number;
  severity: VendorApplicationSeverity;
  reviewHoldStatus: VendorApplicationReviewHoldStatus | null;
  assignedReviewer: { id: string; fullName: string } | null;
  escalatedAt: string | null;
  escalatedToName: string | null;
}

export interface SlaBacklogPage {
  items: SlaBacklogItem[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface SlaBacklogStats {
  backlog: number;
  awaitingEscalation: number;
  escalated: number;
  dueSoon: number;
  /** The next 17:00 run, so the page can say "lúc 17:00 hôm nay" or "ngày mai". */
  nextEscalationAt: string;
}

export interface EscalationResult {
  escalatedIds: string[];
  /** Asked for but left alone: already escalated, or no longer awaiting review. */
  skippedIds: string[];
}

/** The latest 17:00 (Vietnam time) at or before `now`. */
export function latestEscalationCutoff(now: Date): Date {
  const cutoff = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), ESCALATION_HOUR_UTC),
  );
  if (cutoff.getTime() > now.getTime()) cutoff.setUTCDate(cutoff.getUTCDate() - 1);
  return cutoff;
}

/** The first 17:00 (Vietnam time) strictly after `now`. */
export function nextEscalationAt(now: Date): Date {
  const next = latestEscalationCutoff(now);
  next.setUTCDate(next.getUTCDate() + 1);
  return next;
}

/** Whole minutes past the deadline, never negative. */
export function overdueMinutesAt(reviewDueAt: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - reviewDueAt.getTime()) / MS_PER_MINUTE));
}

function toItem(row: SlaBacklogRow, now: Date): SlaBacklogItem {
  return {
    id: row.id,
    legalName: row.legalName,
    status: row.status,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    reviewDueAt: row.reviewDueAt.toISOString(),
    overdueMinutes: overdueMinutesAt(row.reviewDueAt, now),
    severity: row.severity,
    reviewHoldStatus: row.reviewHoldStatus,
    assignedReviewer:
      row.assignedReviewerId === null
        ? null
        : { id: row.assignedReviewerId, fullName: row.assignedReviewerName ?? '' },
    escalatedAt: row.escalatedAt?.toISOString() ?? null,
    escalatedToName: row.escalatedToName,
  };
}

/**
 * The SLA backlog of the compliance desk (plan/10 4a, Figma `504:50363`,
 * DR-0044 §6): hồ sơ awaiting a decision past their 24-hour deadline, their
 * triage (reviewer, severity, hold) and escalation to the head (Q48).
 *
 * Every read and write runs in `runAsAdmin`: the desk works across every
 * applicant, and the review columns refuse writes outside admin mode.
 */
@Injectable()
export class ComplianceSlaService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(ComplianceSlaRepository) private readonly repo: ComplianceSlaRepository,
  ) {}

  async getBacklog(query: QuerySlaBacklogDto, now: Date = new Date()): Promise<SlaBacklogPage> {
    const { page, limit, ...filters } = query;
    const { rows, total } = await this.txManager.runAsAdmin('compliance:sla-backlog', (tx) =>
      this.repo.listBacklog(filters, page, limit, tx),
    );
    return {
      items: rows.map((row) => toItem(row, now)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async getStats(now: Date = new Date()): Promise<SlaBacklogStats> {
    const counts = await this.txManager.runAsAdmin('compliance:sla-stats', (tx) =>
      this.repo.countStats(tx),
    );
    return { ...counts, nextEscalationAt: nextEscalationAt(now).toISOString() };
  }

  async listReviewers(): Promise<ComplianceReviewerRow[]> {
    return this.txManager.runAsAdmin('compliance:reviewers', (tx) => this.repo.listReviewers(tx));
  }

  /**
   * "Leo thang đã chọn". Rows already escalated or decided in the meantime are
   * skipped, not refused: the reviewer picked from a page that may be a minute
   * old, and failing the whole batch for one row helps nobody.
   */
  async escalate(
    applicationIds: readonly string[],
    actorId: string,
    now: Date = new Date(),
  ): Promise<EscalationResult> {
    const unique = [...new Set(applicationIds)];
    return this.txManager.runAsAdmin('compliance:escalate', async (tx) => {
      const head = await this.repo.findEscalationHead(tx);
      if (head === null) throw new EscalationTargetMissingError();

      const escalated = await this.repo.escalate(unique, head, now, tx);
      for (const row of escalated) {
        await this.repo.recordEvent(
          row.id,
          actorId,
          'APPLICATION_ESCALATED',
          {
            escalatedTo: head,
            source: 'MANUAL',
          },
          tx,
        );
        await this.repo.audit(
          actorId,
          'VENDOR_APPLICATION_ESCALATED',
          row.id,
          null,
          {
            escalatedTo: head,
            escalatedAt: now.toISOString(),
            source: 'MANUAL',
          },
          tx,
        );
      }

      const escalatedIds = escalated.map((row) => row.id);
      const done = new Set(escalatedIds);
      return { escalatedIds, skippedIds: unique.filter((id) => !done.has(id)) };
    });
  }

  /**
   * The 17:00 run (Figma `504:50443`): every hồ sơ more than 48 hours late at
   * the latest 17:00 and not yet escalated goes to the head. Idempotent and
   * safe to run any time — the cutoff is the *latest* 17:00, so a server that
   * was down at 17:00 catches up on its next sweep, and a sweep at 18:00 does
   * not pull in a hồ sơ that crossed 48 hours after 17:00.
   *
   * Written as the system: `audit_logs.actor_id` is NULL, and no
   * `vendor_application_events` row is written because that table requires a
   * user actor.
   */
  async runScheduledEscalation(now: Date = new Date()): Promise<number> {
    const cutoff = latestEscalationCutoff(now);
    return this.txManager.runAsAdmin('compliance:auto-escalate', async (tx) => {
      const head = await this.repo.findEscalationHead(tx);
      if (head === null) return 0;

      const due = await this.repo.findDueForAutoEscalation(cutoff, AUTO_ESCALATION_BATCH, tx);
      const escalated = await this.repo.escalate(due, head, now, tx);
      for (const row of escalated) {
        await this.repo.audit(
          null,
          'VENDOR_APPLICATION_ESCALATED',
          row.id,
          null,
          {
            escalatedTo: head,
            escalatedAt: now.toISOString(),
            source: 'SYSTEM_CRON',
            cutoff: cutoff.toISOString(),
          },
          tx,
        );
      }
      return escalated.length;
    });
  }

  /** Reviewer, severity and hold of one hồ sơ still awaiting a decision. */
  async triage(
    id: string,
    dto: TriageApplicationDto,
    actorId: string,
    now: Date = new Date(),
  ): Promise<SlaBacklogItem> {
    return this.txManager.runAsAdmin('compliance:triage', async (tx) => {
      const current = await this.repo.findForUpdate(id, tx);
      if (current === null) throw new VendorApplicationNotFoundError(id);
      if (!(AWAITING_REVIEW as readonly string[]).includes(current.status)) {
        throw new ApplicationNotAwaitingReviewError(id, current.status);
      }
      if (
        dto.assignedReviewerId !== undefined &&
        dto.assignedReviewerId !== null &&
        !(await this.repo.isReviewer(dto.assignedReviewerId, tx))
      ) {
        throw new InvalidComplianceReviewerError(dto.assignedReviewerId);
      }

      const before = {
        assignedReviewerId: current.assignedReviewerId,
        severity: current.severity,
        reviewHoldStatus: current.reviewHoldStatus,
      };
      const after = {
        assignedReviewerId:
          dto.assignedReviewerId === undefined ? before.assignedReviewerId : dto.assignedReviewerId,
        severity: dto.severity ?? before.severity,
        reviewHoldStatus:
          dto.reviewHoldStatus === undefined ? before.reviewHoldStatus : dto.reviewHoldStatus,
      };
      const isChanged =
        after.assignedReviewerId !== before.assignedReviewerId ||
        after.severity !== before.severity ||
        after.reviewHoldStatus !== before.reviewHoldStatus;

      if (isChanged) {
        await this.repo.applyTriage(id, after, now, tx);
        await this.repo.recordEvent(id, actorId, 'APPLICATION_TRIAGED', after, tx);
        await this.repo.audit(actorId, 'VENDOR_APPLICATION_TRIAGED', id, before, after, tx);
      }

      const row = await this.repo.findBacklogRow(id, tx);
      if (row === null) throw new VendorApplicationNotFoundError(id);
      return toItem(row, now);
    });
  }
}
