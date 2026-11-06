import { Injectable } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNotNull, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { Tx } from '@/core/database/drizzle.module.js';
import {
  auditLogs,
  users,
  vendorApplicationEvents,
  vendorApplications,
  type VendorApplicationReviewHoldStatus,
  type VendorApplicationSeverity,
} from '@/core/database/schema/index.js';

import type { SlaOverdueBand } from './dto/compliance-sla.dto.js';

/** Statuses a reviewer still owes a decision on — the queue's own predicate. */
export const AWAITING_REVIEW = ['SUBMITTED', 'RESUBMITTED'] as const;

/** "Quá hạn trên 48 giờ": the band the 17:00 job hands to the head (Figma `504:50443`). */
export const AUTO_ESCALATION_OVERDUE_HOURS = 48;

/** "Sắp đến hạn": not yet late, due within this many hours. */
export const DUE_SOON_HOURS = 6;

export interface SlaBacklogFilters {
  severity?: VendorApplicationSeverity | undefined;
  overdue?: SlaOverdueBand | undefined;
  reviewerId?: string | undefined;
  escalation?: 'ESCALATED' | 'NOT_ESCALATED' | undefined;
}

export interface SlaBacklogRow {
  id: string;
  legalName: string;
  status: string;
  submittedAt: Date | null;
  reviewDueAt: Date;
  severity: VendorApplicationSeverity;
  reviewHoldStatus: VendorApplicationReviewHoldStatus | null;
  assignedReviewerId: string | null;
  assignedReviewerName: string | null;
  escalatedAt: Date | null;
  escalatedToName: string | null;
}

export interface SlaStatsRow {
  backlog: number;
  awaitingEscalation: number;
  escalated: number;
  dueSoon: number;
}

export interface ComplianceReviewerRow {
  id: string;
  fullName: string;
  isHead: boolean;
}

export interface TriagePatch {
  assignedReviewerId?: string | null | undefined;
  severity?: VendorApplicationSeverity | undefined;
  reviewHoldStatus?: VendorApplicationReviewHoldStatus | null | undefined;
}

const hoursAgo = (hours: number): SQL => sql`now() - make_interval(hours => ${hours})`;

/** Awaiting a decision and past the deadline: one hồ sơ of the backlog. */
function backlogPredicate(): SQL {
  return (
    and(
      inArray(vendorApplications.status, [...AWAITING_REVIEW]),
      isNotNull(vendorApplications.reviewDueAt),
      sql`${vendorApplications.reviewDueAt} < now()`,
    ) ?? sql`false`
  );
}

function overdueBandPredicate(band: SlaOverdueBand): SQL {
  const due = vendorApplications.reviewDueAt;
  switch (band) {
    case 'UNDER_24H':
      return gt(due, hoursAgo(24));
    case 'FROM_24H_TO_72H':
      return and(lte(due, hoursAgo(24)), gt(due, hoursAgo(72))) ?? sql`false`;
    case 'OVER_72H':
      return lte(due, hoursAgo(72));
  }
}

/**
 * Reads and writes behind the SLA backlog (plan/10 4a, Figma `504:50363`,
 * DR-0044 §6). Every call runs inside the caller's `runAsAdmin` transaction:
 * the desk works across every applicant, and the review columns of migration
 * 0038 refuse writes outside admin mode (`trg_vendor_applications_review_guard`).
 */
@Injectable()
export class ComplianceSlaRepository {
  async listBacklog(
    filters: SlaBacklogFilters,
    page: number,
    limit: number,
    tx: Tx,
  ): Promise<{ rows: SlaBacklogRow[]; total: number }> {
    const reviewer = alias(users, 'reviewer');
    const head = alias(users, 'escalation_head');

    const conditions: SQL[] = [backlogPredicate()];
    if (filters.severity !== undefined) {
      conditions.push(eq(vendorApplications.severity, filters.severity));
    }
    if (filters.overdue !== undefined) conditions.push(overdueBandPredicate(filters.overdue));
    if (filters.reviewerId === 'UNASSIGNED') {
      conditions.push(isNull(vendorApplications.assignedReviewerId));
    } else if (filters.reviewerId !== undefined) {
      conditions.push(eq(vendorApplications.assignedReviewerId, filters.reviewerId));
    }
    if (filters.escalation === 'ESCALATED') {
      conditions.push(isNotNull(vendorApplications.escalatedAt));
    } else if (filters.escalation === 'NOT_ESCALATED') {
      conditions.push(isNull(vendorApplications.escalatedAt));
    }
    const where = and(...conditions);

    const [rows, counted] = await Promise.all([
      tx
        .select({
          id: vendorApplications.id,
          legalName: vendorApplications.legalName,
          status: vendorApplications.status,
          submittedAt: vendorApplications.submittedAt,
          reviewDueAt: vendorApplications.reviewDueAt,
          severity: vendorApplications.severity,
          reviewHoldStatus: vendorApplications.reviewHoldStatus,
          assignedReviewerId: vendorApplications.assignedReviewerId,
          assignedReviewerName: reviewer.fullName,
          escalatedAt: vendorApplications.escalatedAt,
          escalatedToName: head.fullName,
        })
        .from(vendorApplications)
        .leftJoin(reviewer, eq(reviewer.id, vendorApplications.assignedReviewerId))
        .leftJoin(head, eq(head.id, vendorApplications.escalatedTo))
        .where(where)
        // "sắp xếp theo thời lượng quá hạn giảm dần": the oldest deadline first.
        .orderBy(asc(vendorApplications.reviewDueAt), asc(vendorApplications.id))
        .limit(limit)
        .offset((page - 1) * limit),
      tx
        .select({ total: sql<number>`count(*)::int` })
        .from(vendorApplications)
        .where(where),
    ]);

    return {
      rows: rows.flatMap((row) =>
        row.reviewDueAt === null ? [] : [{ ...row, reviewDueAt: row.reviewDueAt }],
      ),
      total: counted[0]?.total ?? 0,
    };
  }

  async countStats(tx: Tx): Promise<SlaStatsRow> {
    const due = vendorApplications.reviewDueAt;
    const [row] = await tx
      .select({
        backlog: sql<number>`count(*) filter (where ${due} < now())::int`,
        awaitingEscalation: sql<number>`count(*) filter (
          where ${due} <= ${hoursAgo(AUTO_ESCALATION_OVERDUE_HOURS)}
            and ${vendorApplications.escalatedAt} is null
        )::int`,
        escalated: sql<number>`count(*) filter (
          where ${due} < now() and ${vendorApplications.escalatedAt} is not null
        )::int`,
        dueSoon: sql<number>`count(*) filter (
          where ${due} >= now() and ${due} < now() + make_interval(hours => ${DUE_SOON_HOURS})
        )::int`,
      })
      .from(vendorApplications)
      .where(and(inArray(vendorApplications.status, [...AWAITING_REVIEW]), isNotNull(due)));

    return {
      backlog: row?.backlog ?? 0,
      awaitingEscalation: row?.awaitingEscalation ?? 0,
      escalated: row?.escalated ?? 0,
      dueSoon: row?.dueSoon ?? 0,
    };
  }

  /**
   * Who may hold a hồ sơ: compliance staff and the full platform admins
   * (`platform_desk IS NULL`, who keep `manage all`). Active accounts only.
   */
  async listReviewers(tx: Tx): Promise<ComplianceReviewerRow[]> {
    return tx
      .select({
        id: users.id,
        fullName: users.fullName,
        isHead: sql<boolean>`${users.platformDesk} is null`,
      })
      .from(users)
      .where(
        and(
          eq(users.role, 'PLATFORM_ADMIN'),
          or(eq(users.platformDesk, 'COMPLIANCE'), isNull(users.platformDesk)),
          eq(users.isActive, true),
          isNull(users.deletedAt),
        ),
      )
      .orderBy(asc(users.fullName), asc(users.id));
  }

  async isReviewer(userId: string, tx: Tx): Promise<boolean> {
    const rows = await tx
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.id, userId),
          eq(users.role, 'PLATFORM_ADMIN'),
          or(eq(users.platformDesk, 'COMPLIANCE'), isNull(users.platformDesk)),
          eq(users.isActive, true),
          isNull(users.deletedAt),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  /**
   * Q48: "Trưởng phòng" is a full platform admin. With several, the oldest
   * active account receives the escalation — TODO(Q48): a named head when the
   * user screen (`/admin/users`, plan/04) can mark one.
   */
  async findEscalationHead(tx: Tx): Promise<string | null> {
    const [row] = await tx
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.role, 'PLATFORM_ADMIN'),
          isNull(users.platformDesk),
          eq(users.isActive, true),
          isNull(users.deletedAt),
        ),
      )
      .orderBy(asc(users.createdAt), asc(users.id))
      .limit(1);
    return row?.id ?? null;
  }

  async findForUpdate(
    id: string,
    tx: Tx,
  ): Promise<{
    id: string;
    status: string;
    severity: VendorApplicationSeverity;
    reviewHoldStatus: VendorApplicationReviewHoldStatus | null;
    assignedReviewerId: string | null;
  } | null> {
    const [row] = await tx
      .select({
        id: vendorApplications.id,
        status: vendorApplications.status,
        severity: vendorApplications.severity,
        reviewHoldStatus: vendorApplications.reviewHoldStatus,
        assignedReviewerId: vendorApplications.assignedReviewerId,
      })
      .from(vendorApplications)
      .where(eq(vendorApplications.id, id))
      .limit(1)
      .for('update');
    return row ?? null;
  }

  async findBacklogRow(id: string, tx: Tx): Promise<SlaBacklogRow | null> {
    const reviewer = alias(users, 'reviewer');
    const head = alias(users, 'escalation_head');
    const [row] = await tx
      .select({
        id: vendorApplications.id,
        legalName: vendorApplications.legalName,
        status: vendorApplications.status,
        submittedAt: vendorApplications.submittedAt,
        reviewDueAt: vendorApplications.reviewDueAt,
        severity: vendorApplications.severity,
        reviewHoldStatus: vendorApplications.reviewHoldStatus,
        assignedReviewerId: vendorApplications.assignedReviewerId,
        assignedReviewerName: reviewer.fullName,
        escalatedAt: vendorApplications.escalatedAt,
        escalatedToName: head.fullName,
      })
      .from(vendorApplications)
      .leftJoin(reviewer, eq(reviewer.id, vendorApplications.assignedReviewerId))
      .leftJoin(head, eq(head.id, vendorApplications.escalatedTo))
      .where(eq(vendorApplications.id, id))
      .limit(1);
    if (row?.reviewDueAt === null || row === undefined) return null;
    return { ...row, reviewDueAt: row.reviewDueAt };
  }

  async applyTriage(id: string, patch: TriagePatch, now: Date, tx: Tx): Promise<void> {
    await tx
      .update(vendorApplications)
      .set({
        ...(patch.assignedReviewerId === undefined
          ? {}
          : { assignedReviewerId: patch.assignedReviewerId }),
        ...(patch.severity === undefined ? {} : { severity: patch.severity }),
        ...(patch.reviewHoldStatus === undefined
          ? {}
          : { reviewHoldStatus: patch.reviewHoldStatus }),
        updatedAt: now,
      })
      .where(eq(vendorApplications.id, id));
  }

  /**
   * Marks the given hồ sơ escalated, skipping any already escalated or no
   * longer awaiting review. The predicate sits in the `WHERE`, so two callers
   * racing (the 17:00 job and a reviewer, or two API replicas) escalate a row
   * once: the loser updates nothing.
   */
  async escalate(
    ids: readonly string[],
    escalatedTo: string,
    now: Date,
    tx: Tx,
  ): Promise<{ id: string; legalName: string }[]> {
    if (ids.length === 0) return [];
    return tx
      .update(vendorApplications)
      .set({ escalatedAt: now, escalatedTo, updatedAt: now })
      .where(
        and(
          inArray(vendorApplications.id, [...ids]),
          inArray(vendorApplications.status, [...AWAITING_REVIEW]),
          isNull(vendorApplications.escalatedAt),
        ),
      )
      .returning({ id: vendorApplications.id, legalName: vendorApplications.legalName });
  }

  /**
   * Hồ sơ the scheduled run escalates: awaiting review, not escalated, and
   * more than 48 hours late at `cutoff` (the latest 17:00).
   */
  async findDueForAutoEscalation(cutoff: Date, limit: number, tx: Tx): Promise<string[]> {
    const threshold = new Date(cutoff.getTime() - AUTO_ESCALATION_OVERDUE_HOURS * 3_600_000);
    const rows = await tx
      .select({ id: vendorApplications.id })
      .from(vendorApplications)
      .where(
        and(
          inArray(vendorApplications.status, [...AWAITING_REVIEW]),
          isNull(vendorApplications.escalatedAt),
          lte(vendorApplications.reviewDueAt, threshold),
        ),
      )
      .orderBy(asc(vendorApplications.reviewDueAt))
      .limit(limit);
    return rows.map((row) => row.id);
  }

  async recordEvent(
    applicationId: string,
    actorId: string,
    eventType: 'APPLICATION_ESCALATED' | 'APPLICATION_TRIAGED',
    payload: Record<string, unknown>,
    tx: Tx,
  ): Promise<void> {
    await tx.insert(vendorApplicationEvents).values({ applicationId, actorId, eventType, payload });
  }

  /** `actorId` null is the scheduled job (no user did it). */
  async audit(
    actorId: string | null,
    action: 'VENDOR_APPLICATION_ESCALATED' | 'VENDOR_APPLICATION_TRIAGED',
    applicationId: string,
    beforeState: Record<string, unknown> | null,
    afterState: Record<string, unknown>,
    tx: Tx,
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId,
      action,
      resourceType: 'VendorApplication',
      resourceId: applicationId,
      beforeState,
      afterState,
    });
  }
}
