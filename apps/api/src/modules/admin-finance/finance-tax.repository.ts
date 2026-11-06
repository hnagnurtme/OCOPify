import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, inArray, lt, or, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  auditLogs,
  subOrders,
  taxValidationIssues,
  users,
  vendorApplications,
  vendorPayoutAccounts,
  vendors,
} from '@/core/database/schema/index.js';

import {
  FINANCE_AUDIT_ACTIONS,
  type TaxIssueStatusValue,
  type TaxValidationFieldValue,
  type TaxValidationSeverityValue,
} from './admin-finance.constants.js';
import type { DetectedIssue } from './tax-validation.rules.js';

/*
 * Reads and writes of "Kê khai thuế" (step 4e, migration 0042). Admin mode
 * only (DR-0047 §2). Never selects a CCCD or account number into a row that
 * leaves the service unmasked.
 */

export interface Window {
  from: Date;
  to: Date;
}

export interface TaxReportDbRow {
  vendorId: string;
  vendorName: string;
  entityType: string | null;
  taxId: string | null;
  addressDetail: string | null;
  addressWard: string | null;
  addressDistrict: string | null;
  addressProvince: string | null;
  revenueMinor: number;
  orderCount: number;
  commissionMinor: number;
  openIssueCount: number;
  openErrorCount: number;
}

export interface TaxSubjectDbRow {
  vendorId: string;
  entityType: string | null;
  taxId: string | null;
  addressProvince: string | null;
  addressWard: string | null;
  addressDetail: string | null;
  applicationId: string | null;
  legalRepCccd: string | null;
  legalRepName: string | null;
  bankCode: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
}

export interface TaxIssueDbRow {
  id: string;
  periodQuarter: string;
  vendorId: string;
  vendorName: string;
  field: TaxValidationFieldValue;
  issueCode: string;
  severity: TaxValidationSeverityValue;
  status: TaxIssueStatusValue;
  detail: string | null;
  resolutionNote: string | null;
  resolvedAt: Date | null;
  detectedAt: Date;
}

export interface TaxAuditDbRow {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorEmail: string | null;
  afterState: unknown;
  createdAt: Date;
}

function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

const ISSUE_SELECT = {
  id: taxValidationIssues.id,
  periodQuarter: taxValidationIssues.periodQuarter,
  vendorId: taxValidationIssues.vendorId,
  vendorName: vendors.name,
  field: taxValidationIssues.field,
  issueCode: taxValidationIssues.issueCode,
  severity: taxValidationIssues.severity,
  status: taxValidationIssues.status,
  detail: taxValidationIssues.detail,
  resolutionNote: taxValidationIssues.resolutionNote,
  resolvedAt: taxValidationIssues.resolvedAt,
  detectedAt: taxValidationIssues.detectedAt,
};

@Injectable()
export class FinanceTaxRepository {
  /** Per-shop sales of the quarter: delivered sub-orders, by `delivered_at`. */
  private salesOf(window: Window, tx: Tx) {
    return tx
      .select({
        vendorId: subOrders.vendorId,
        revenue: sql<string>`COALESCE(SUM(${subOrders.subOrderValueMinor}), 0)`.as('revenue'),
        orderCount: sql<number>`COUNT(*)::int`.as('order_count'),
        commission: sql<string>`COALESCE(SUM(${subOrders.commissionAmountMinor}), 0)`.as(
          'commission',
        ),
      })
      .from(subOrders)
      .where(
        and(
          inArray(subOrders.status, ['DELIVERED', 'COMPLETED']),
          gte(subOrders.deliveredAt, window.from),
          lt(subOrders.deliveredAt, window.to),
        ),
      )
      .groupBy(subOrders.vendorId)
      .as('sales');
  }

  private openIssues(quarter: string, severity?: TaxValidationSeverityValue): SQL<number> {
    const severityFilter = severity === undefined ? sql`` : sql` AND i.severity = ${severity}`;
    return sql<number>`(
      SELECT COUNT(*)::int FROM tax_validation_issues i
      WHERE i.vendor_id = ${vendors.id} AND i.period_quarter = ${quarter} AND i.status = 'OPEN'${severityFilter}
    )`;
  }

  async findReportPage(
    query: { quarter: string; window: Window; q?: string | undefined; page: number; limit: number },
    tx: Tx,
  ): Promise<{ rows: TaxReportDbRow[]; total: number }> {
    const sales = this.salesOf(query.window, tx);
    const conditions: (SQL | undefined)[] = [
      or(eq(vendors.isActive, true), sql`${sales.vendorId} IS NOT NULL`),
    ];
    if (query.q !== undefined) {
      const pattern = likePattern(query.q);
      conditions.push(
        or(sql`${vendors.name} ILIKE ${pattern}`, sql`${vendors.taxId} ILIKE ${pattern}`),
      );
    }
    const where = and(...conditions);

    const totalRows = await tx
      .select({ total: count() })
      .from(vendors)
      .leftJoin(sales, eq(sales.vendorId, vendors.id))
      .where(where);

    const rows = await tx
      .select({
        vendorId: vendors.id,
        vendorName: vendors.name,
        entityType: vendors.entityType,
        taxId: vendors.taxId,
        addressDetail: vendors.addressDetail,
        addressWard: vendors.addressWard,
        addressDistrict: vendors.addressDistrict,
        addressProvince: vendors.addressProvince,
        revenue: sql<string | null>`${sales.revenue}`,
        orderCount: sql<number | null>`${sales.orderCount}`,
        commission: sql<string | null>`${sales.commission}`,
        openIssueCount: this.openIssues(query.quarter),
        openErrorCount: this.openIssues(query.quarter, 'ERROR'),
      })
      .from(vendors)
      .leftJoin(sales, eq(sales.vendorId, vendors.id))
      .where(where)
      .orderBy(sql`COALESCE(${sales.revenue}, 0) DESC`, asc(vendors.name))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);

    return { rows: rows.map(normaliseReport), total: totalRows[0]?.total ?? 0 };
  }

  /** Every shop of the quarter, for totals and the export file. */
  async findAllReportRows(quarter: string, window: Window, tx: Tx): Promise<TaxReportDbRow[]> {
    const sales = this.salesOf(window, tx);
    const rows = await tx
      .select({
        vendorId: vendors.id,
        vendorName: vendors.name,
        entityType: vendors.entityType,
        taxId: vendors.taxId,
        addressDetail: vendors.addressDetail,
        addressWard: vendors.addressWard,
        addressDistrict: vendors.addressDistrict,
        addressProvince: vendors.addressProvince,
        revenue: sql<string | null>`${sales.revenue}`,
        orderCount: sql<number | null>`${sales.orderCount}`,
        commission: sql<string | null>`${sales.commission}`,
        openIssueCount: this.openIssues(quarter),
        openErrorCount: this.openIssues(quarter, 'ERROR'),
      })
      .from(vendors)
      .leftJoin(sales, eq(sales.vendorId, vendors.id))
      .where(or(eq(vendors.isActive, true), sql`${sales.vendorId} IS NOT NULL`))
      .orderBy(asc(vendors.name));
    return rows.map(normaliseReport);
  }

  async findReportRow(
    quarter: string,
    window: Window,
    vendorId: string,
    tx: Tx,
  ): Promise<TaxReportDbRow | undefined> {
    const sales = this.salesOf(window, tx);
    const rows = await tx
      .select({
        vendorId: vendors.id,
        vendorName: vendors.name,
        entityType: vendors.entityType,
        taxId: vendors.taxId,
        addressDetail: vendors.addressDetail,
        addressWard: vendors.addressWard,
        addressDistrict: vendors.addressDistrict,
        addressProvince: vendors.addressProvince,
        revenue: sql<string | null>`${sales.revenue}`,
        orderCount: sql<number | null>`${sales.orderCount}`,
        commission: sql<string | null>`${sales.commission}`,
        openIssueCount: this.openIssues(quarter),
        openErrorCount: this.openIssues(quarter, 'ERROR'),
      })
      .from(vendors)
      .leftJoin(sales, eq(sales.vendorId, vendors.id))
      .where(eq(vendors.id, vendorId))
      .limit(1);
    const row = rows[0];
    return row === undefined ? undefined : normaliseReport(row);
  }

  /**
   * The facts the checks need. The ID comes from the latest accepted
   * application; the bank account comes from the shop's `ACTIVE`
   * `vendor_payout_accounts` row, the same source payouts use (DR-0053
   * replaced Q47's "latest application").
   */
  async findTaxSubjects(tx: Tx, vendorId?: string): Promise<TaxSubjectDbRow[]> {
    const latest = tx
      .selectDistinctOn([vendorApplications.approvedVendorId], {
        vendorId: vendorApplications.approvedVendorId,
        applicationId: sql<string>`${vendorApplications.id}`.as('application_id'),
        legalRepCccd: vendorApplications.legalRepCccd,
        legalRepName: sql<string | null>`${vendorApplications.legalRepName}`.as('legal_rep_name'),
      })
      .from(vendorApplications)
      .where(eq(vendorApplications.status, 'ACCEPTED'))
      .orderBy(
        vendorApplications.approvedVendorId,
        sql`${vendorApplications.reviewedAt} DESC NULLS LAST`,
        desc(vendorApplications.updatedAt),
      )
      .as('latest_application');

    return tx
      .select({
        vendorId: vendors.id,
        entityType: vendors.entityType,
        taxId: vendors.taxId,
        addressProvince: vendors.addressProvince,
        addressWard: vendors.addressWard,
        addressDetail: vendors.addressDetail,
        applicationId: sql<string | null>`${latest.applicationId}`,
        legalRepCccd: sql<string | null>`${latest.legalRepCccd}`,
        legalRepName: sql<
          string | null
        >`COALESCE(${vendors.legalRepresentativeName}, ${latest.legalRepName})`,
        bankCode: sql<string | null>`${vendorPayoutAccounts.bankCode}`,
        bankName: sql<string | null>`${vendorPayoutAccounts.bankName}`,
        bankAccountNumber: sql<string | null>`${vendorPayoutAccounts.accountNumber}`,
        bankAccountHolder: sql<string | null>`${vendorPayoutAccounts.accountHolder}`,
      })
      .from(vendors)
      .leftJoin(latest, eq(latest.vendorId, vendors.id))
      .leftJoin(
        vendorPayoutAccounts,
        and(
          eq(vendorPayoutAccounts.vendorId, vendors.id),
          eq(vendorPayoutAccounts.status, 'ACTIVE'),
        ),
      )
      .where(vendorId === undefined ? eq(vendors.isActive, true) : eq(vendors.id, vendorId));
  }

  /** Inserts what is new; an issue already open stays as it is. */
  async insertIssues(
    quarter: string,
    issues: readonly (DetectedIssue & { vendorId: string })[],
    tx: Tx,
  ): Promise<number> {
    if (issues.length === 0) return 0;
    const rows = await tx
      .insert(taxValidationIssues)
      .values(
        issues.map((issue) => ({
          periodQuarter: quarter,
          vendorId: issue.vendorId,
          field: issue.field,
          issueCode: issue.issueCode,
          severity: issue.severity,
          detail: issue.detail,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: taxValidationIssues.id });
    return rows.length;
  }

  async findOpenIssueKeys(
    quarter: string,
    tx: Tx,
  ): Promise<{ id: string; vendorId: string; field: string; issueCode: string }[]> {
    return tx
      .select({
        id: taxValidationIssues.id,
        vendorId: taxValidationIssues.vendorId,
        field: taxValidationIssues.field,
        issueCode: taxValidationIssues.issueCode,
      })
      .from(taxValidationIssues)
      .where(
        and(eq(taxValidationIssues.periodQuarter, quarter), eq(taxValidationIssues.status, 'OPEN')),
      );
  }

  async closeIssues(
    ids: readonly string[],
    status: 'RESOLVED' | 'IGNORED',
    note: string | null,
    userId: string,
    tx: Tx,
  ): Promise<string[]> {
    if (ids.length === 0) return [];
    const now = new Date();
    const rows = await tx
      .update(taxValidationIssues)
      .set({
        status,
        resolutionNote: note,
        resolvedAt: now,
        resolvedByUserId: userId,
        updatedAt: now,
      })
      .where(and(inArray(taxValidationIssues.id, [...ids]), eq(taxValidationIssues.status, 'OPEN')))
      .returning({ id: taxValidationIssues.id });
    return rows.map((row) => row.id);
  }

  async countOpenIssues(quarter: string, tx: Tx): Promise<number> {
    const rows = await tx
      .select({ total: count() })
      .from(taxValidationIssues)
      .where(
        and(eq(taxValidationIssues.periodQuarter, quarter), eq(taxValidationIssues.status, 'OPEN')),
      );
    return rows[0]?.total ?? 0;
  }

  async findIssuePage(
    query: {
      quarter: string;
      status?: TaxIssueStatusValue | undefined;
      field?: TaxValidationFieldValue | undefined;
      vendorId?: string | undefined;
      page: number;
      limit: number;
    },
    tx: Tx,
  ): Promise<{ rows: TaxIssueDbRow[]; total: number }> {
    const conditions: (SQL | undefined)[] = [eq(taxValidationIssues.periodQuarter, query.quarter)];
    if (query.status !== undefined) conditions.push(eq(taxValidationIssues.status, query.status));
    if (query.field !== undefined) conditions.push(eq(taxValidationIssues.field, query.field));
    if (query.vendorId !== undefined) {
      conditions.push(eq(taxValidationIssues.vendorId, query.vendorId));
    }
    const where = and(...conditions);

    const totalRows = await tx.select({ total: count() }).from(taxValidationIssues).where(where);
    const rows = await tx
      .select(ISSUE_SELECT)
      .from(taxValidationIssues)
      .innerJoin(vendors, eq(vendors.id, taxValidationIssues.vendorId))
      .where(where)
      .orderBy(
        sql`CASE ${taxValidationIssues.status} WHEN 'OPEN' THEN 0 ELSE 1 END`,
        sql`CASE ${taxValidationIssues.severity} WHEN 'ERROR' THEN 0 ELSE 1 END`,
        desc(taxValidationIssues.detectedAt),
      )
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);
    return { rows, total: totalRows[0]?.total ?? 0 };
  }

  async findIssue(id: string, tx: Tx): Promise<TaxIssueDbRow | undefined> {
    const rows = await tx
      .select(ISSUE_SELECT)
      .from(taxValidationIssues)
      .innerJoin(vendors, eq(vendors.id, taxValidationIssues.vendorId))
      .where(eq(taxValidationIssues.id, id))
      .limit(1);
    return rows[0];
  }

  /** "Nhật ký hiệu chỉnh" of one shop: the desk's tax audits on it. */
  async findTaxAudit(vendorId: string, limit: number, tx: Tx): Promise<TaxAuditDbRow[]> {
    return tx
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        resourceType: auditLogs.resourceType,
        resourceId: auditLogs.resourceId,
        actorEmail: users.email,
        afterState: auditLogs.afterState,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.actorId))
      .where(
        and(
          eq(auditLogs.vendorId, vendorId),
          inArray(auditLogs.action, [FINANCE_AUDIT_ACTIONS.TAX_ISSUE_RESOLVED]),
        ),
      )
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);
  }
}

function normaliseReport(row: {
  vendorId: string;
  vendorName: string;
  entityType: string | null;
  taxId: string | null;
  addressDetail: string | null;
  addressWard: string | null;
  addressDistrict: string | null;
  addressProvince: string | null;
  revenue: string | number | null;
  orderCount: number | null;
  commission: string | number | null;
  openIssueCount: number;
  openErrorCount: number;
}): TaxReportDbRow {
  return {
    vendorId: row.vendorId,
    vendorName: row.vendorName,
    entityType: row.entityType,
    taxId: row.taxId,
    addressDetail: row.addressDetail,
    addressWard: row.addressWard,
    addressDistrict: row.addressDistrict,
    addressProvince: row.addressProvince,
    revenueMinor: Number(row.revenue ?? 0),
    orderCount: row.orderCount ?? 0,
    commissionMinor: Number(row.commission ?? 0),
    openIssueCount: row.openIssueCount,
    openErrorCount: row.openErrorCount,
  };
}
