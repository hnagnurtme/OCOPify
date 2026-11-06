import { Inject, Injectable } from '@nestjs/common';

import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  ComplianceSummaryRepository,
  SUMMARY_LIST_LIMIT,
  type ComplianceActivityRow,
  type ComplianceUrgentRow,
} from './compliance-summary.repository.js';

const MS_PER_HOUR = 60 * 60 * 1000;

export interface ComplianceSummary {
  pendingApplications: { total: number; submittedToday: number };
  activeVendors: { total: number; newThisMonth: number };
  ocopCertifications: { active: number; expiringWithin30Days: number };
  recentActivity: {
    id: number;
    applicationId: string;
    legalName: string;
    eventType: string;
    actorName: string | null;
    createdAt: string;
  }[];
  urgentApplications: {
    id: string;
    legalName: string;
    reviewDueAt: string;
    overdueHours: number;
  }[];
}

/** Whole hours past the deadline, never negative. */
export function overdueHoursAt(reviewDueAt: Date, now: Date): number {
  return Math.max(0, Math.floor((now.getTime() - reviewDueAt.getTime()) / MS_PER_HOUR));
}

function toActivity(row: ComplianceActivityRow): ComplianceSummary['recentActivity'][number] {
  return {
    id: row.id,
    applicationId: row.applicationId,
    legalName: row.legalName,
    eventType: row.eventType,
    actorName: row.actorName,
    createdAt: row.createdAt.toISOString(),
  };
}

function toUrgent(
  row: ComplianceUrgentRow,
  now: Date,
): ComplianceSummary['urgentApplications'][number] {
  return {
    id: row.id,
    legalName: row.legalName,
    reviewDueAt: row.reviewDueAt.toISOString(),
    overdueHours: overdueHoursAt(row.reviewDueAt, now),
  };
}

/**
 * "Tổng quan" of the compliance desk (Figma `224:11157`, DR-0044 §2): four
 * counts, the newest review events and the most overdue hồ sơ, in one
 * transaction so the page has one loading and one error state.
 */
@Injectable()
export class ComplianceSummaryService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(ComplianceSummaryRepository) private readonly repo: ComplianceSummaryRepository,
  ) {}

  async getSummary(now: Date = new Date()): Promise<ComplianceSummary> {
    return this.txManager.runAsAdmin('compliance:summary', async (tx) => {
      const [counts, activity, urgent] = await Promise.all([
        this.repo.countAll(tx),
        this.repo.findRecentActivity(SUMMARY_LIST_LIMIT, tx),
        this.repo.findOverdueApplications(SUMMARY_LIST_LIMIT, tx),
      ]);

      return {
        pendingApplications: { total: counts.pendingTotal, submittedToday: counts.submittedToday },
        activeVendors: { total: counts.activeVendors, newThisMonth: counts.newVendorsThisMonth },
        ocopCertifications: {
          active: counts.ocopActive,
          expiringWithin30Days: counts.ocopExpiringSoon,
        },
        recentActivity: activity.map(toActivity),
        urgentApplications: urgent.map((row) => toUrgent(row, now)),
      };
    });
  }
}
