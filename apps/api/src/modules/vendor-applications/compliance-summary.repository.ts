import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';

import { Tx } from '@/core/database/drizzle.module.js';
import {
  productCertifications,
  products,
  users,
  vendorApplicationEvents,
  vendorApplications,
  vendors,
} from '@/core/database/schema/index.js';

/** Statuses a reviewer still owes a decision on — the queue's own predicate. */
const AWAITING_REVIEW = ['SUBMITTED', 'RESUBMITTED'] as const;

/** How far ahead "Sắp hết hạn OCOP" looks (same 30-day band as Q41). */
export const OCOP_EXPIRING_SOON_DAYS = 30;

/** How many rows each list block of the overview shows. */
export const SUMMARY_LIST_LIMIT = 5;

/**
 * Calendar boundaries are read in Vietnam time: "hôm nay" for a reviewer in
 * Hà Nội starts at 00:00 +07, not at UTC midnight (07:00 local).
 */
const TODAY_START_VN = sql`(date_trunc('day', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')`;
const MONTH_START_VN = sql`(date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')`;

export interface ComplianceCountsRow {
  pendingTotal: number;
  submittedToday: number;
  activeVendors: number;
  newVendorsThisMonth: number;
  ocopActive: number;
  ocopExpiringSoon: number;
}

export interface ComplianceActivityRow {
  id: number;
  applicationId: string;
  legalName: string;
  eventType: string;
  actorName: string | null;
  createdAt: Date;
}

export interface ComplianceUrgentRow {
  id: string;
  legalName: string;
  reviewDueAt: Date;
}

/**
 * Reads behind `GET compliance/summary` (DR-0044 §2). Every query runs inside
 * the caller's `runAsAdmin` transaction: the desk reads across all gian hàng.
 */
@Injectable()
export class ComplianceSummaryRepository {
  async countAll(tx: Tx): Promise<ComplianceCountsRow> {
    const [applications, activeVendors, ocop] = await Promise.all([
      tx
        .select({
          pendingTotal: sql<number>`count(*) filter (
            where ${vendorApplications.status} in ('SUBMITTED', 'RESUBMITTED')
          )::int`,
          submittedToday: sql<number>`count(*) filter (
            where ${vendorApplications.submittedAt} >= ${TODAY_START_VN}
          )::int`,
        })
        .from(vendorApplications),
      tx
        .select({
          total: sql<number>`count(*)::int`,
          newThisMonth: sql<number>`count(*) filter (
            where ${vendors.createdAt} >= ${MONTH_START_VN}
          )::int`,
        })
        .from(vendors)
        .where(and(eq(vendors.isActive, true), isNull(vendors.deletedAt))),
      tx
        .select({
          active: sql<number>`count(*) filter (
            where ${productCertifications.issuedAt} <= now()
              and ${productCertifications.expiresAt} > now()
          )::int`,
          expiringSoon: sql<number>`count(*) filter (
            where ${productCertifications.expiresAt} > now()
              and ${productCertifications.expiresAt} <= now() + make_interval(days => ${OCOP_EXPIRING_SOON_DAYS})
          )::int`,
        })
        .from(productCertifications)
        .innerJoin(products, eq(products.id, productCertifications.productId))
        // The one certificate per product the storefront reads (same clause as
        // `CURRENT_PRODUCT_CERTIFICATION` in admin-insights).
        .where(
          and(
            eq(productCertifications.isCurrent, true),
            eq(productCertifications.status, 'VERIFIED'),
            isNull(productCertifications.deletedAt),
            isNull(products.deletedAt),
          ),
        ),
    ]);

    return {
      pendingTotal: applications[0]?.pendingTotal ?? 0,
      submittedToday: applications[0]?.submittedToday ?? 0,
      activeVendors: activeVendors[0]?.total ?? 0,
      newVendorsThisMonth: activeVendors[0]?.newThisMonth ?? 0,
      ocopActive: ocop[0]?.active ?? 0,
      ocopExpiringSoon: ocop[0]?.expiringSoon ?? 0,
    };
  }

  /** The newest events across every hồ sơ, newest first. */
  async findRecentActivity(limit: number, tx: Tx): Promise<ComplianceActivityRow[]> {
    return tx
      .select({
        id: vendorApplicationEvents.id,
        applicationId: vendorApplicationEvents.applicationId,
        legalName: vendorApplications.legalName,
        eventType: vendorApplicationEvents.eventType,
        actorName: users.fullName,
        createdAt: vendorApplicationEvents.createdAt,
      })
      .from(vendorApplicationEvents)
      .innerJoin(
        vendorApplications,
        eq(vendorApplications.id, vendorApplicationEvents.applicationId),
      )
      .leftJoin(users, eq(users.id, vendorApplicationEvents.actorId))
      .orderBy(desc(vendorApplicationEvents.createdAt), desc(vendorApplicationEvents.id))
      .limit(limit);
  }

  /**
   * Hồ sơ past their review deadline, the longest overdue first. Same
   * predicate as the queue's "quá hạn" filter, so the block and the filter
   * agree on which hồ sơ are late.
   */
  async findOverdueApplications(limit: number, tx: Tx): Promise<ComplianceUrgentRow[]> {
    const rows = await tx
      .select({
        id: vendorApplications.id,
        legalName: vendorApplications.legalName,
        reviewDueAt: vendorApplications.reviewDueAt,
      })
      .from(vendorApplications)
      .where(
        and(
          inArray(vendorApplications.status, [...AWAITING_REVIEW]),
          lt(vendorApplications.reviewDueAt, sql`now()`),
        ),
      )
      .orderBy(vendorApplications.reviewDueAt)
      .limit(limit);

    return rows.flatMap((row) =>
      row.reviewDueAt === null
        ? []
        : [{ id: row.id, legalName: row.legalName, reviewDueAt: row.reviewDueAt }],
    );
  }
}
