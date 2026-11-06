import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import { type Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  FINANCE_AUDIT_ACTIONS,
  FINANCE_UTC_OFFSET_MS,
  HOUSEHOLD_PIT_BPS,
  HOUSEHOLD_VAT_BPS,
  XLSX_MIME_TYPE,
} from './admin-finance.constants.js';
import { toPageMeta } from './admin-finance.service.js';
import type {
  CreateTaxExportDto,
  QueryTaxIssuesDto,
  QueryTaxReportDto,
  ResolveTaxIssueDto,
} from './dto/index.js';
import {
  FinanceResourceNotFoundError,
  FinanceStateConflictError,
} from './errors/admin-finance.errors.js';
import { buildXlsx } from './export/xlsx-writer.js';
import { insertFinanceAudit, maskAccount } from './finance-audit.js';
import type { FinanceFile } from './finance-payouts.response.js';
import {
  FinanceTaxRepository,
  type TaxIssueDbRow,
  type TaxReportDbRow,
  type Window,
} from './finance-tax.repository.js';
import type {
  TaxIssue,
  TaxReport,
  TaxReportRow,
  TaxValidationRun,
  TaxVendorDetail,
} from './finance-tax.response.js';
import { quarterBounds, validateTaxSubject, withholdingOf } from './tax-validation.rules.js';

export interface TaxReportPage {
  items: TaxReportRow[];
  meta: PaginationMeta;
}

export interface TaxIssuePage {
  items: TaxIssue[];
  meta: PaginationMeta;
}

const AUDIT_LOG_LIMIT = 20;

/**
 * "Kê khai thuế" and "Kiểm tra dữ liệu báo cáo thuế" (step 4e, DR-0045 §8).
 *
 * Q54: Excel only. TODO(tax-xml-format): the XML option stays visible and
 * disabled in the dialog until the accountant supplies the template.
 */
@Injectable()
export class FinanceTaxService {
  constructor(
    @Inject(FinanceTaxRepository) private readonly repo: FinanceTaxRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  async listReport(dto: QueryTaxReportDto): Promise<TaxReportPage> {
    const window = quarterWindow(dto.quarter);
    const { rows, total } = await this.txManager.runAsAdmin('finance:tax-report', (tx) =>
      this.repo.findReportPage(
        { quarter: dto.quarter, window, q: dto.q, page: dto.page, limit: dto.limit },
        tx,
      ),
    );
    return { items: rows.map(toReportRow), meta: toPageMeta(dto.page, dto.limit, total) };
  }

  async getReportSummary(quarter: string): Promise<TaxReport> {
    const rows = await this.txManager.runAsAdmin('finance:tax-report-summary', (tx) =>
      this.repo.findAllReportRows(quarter, quarterWindow(quarter), tx),
    );
    return summarise(quarter, rows.map(toReportRow));
  }

  async getVendorDetail(vendorId: string, quarter: string): Promise<TaxVendorDetail> {
    return this.txManager.runAsAdmin('finance:tax-vendor', async (tx) => {
      const report = await this.repo.findReportRow(quarter, quarterWindow(quarter), vendorId, tx);
      if (report === undefined) throw new FinanceResourceNotFoundError('Vendor', vendorId);
      const [subject] = await this.repo.findTaxSubjects(tx, vendorId);
      const issues = await this.repo.findIssuePage({ quarter, vendorId, page: 1, limit: 100 }, tx);
      const log = await this.repo.findTaxAudit(vendorId, AUDIT_LOG_LIMIT, tx);

      return {
        quarter,
        report: toReportRow(report),
        profile: {
          legalRepresentativeName: subject?.legalRepName ?? null,
          cccdMasked: maskAccount(subject?.legalRepCccd ?? null),
          bankName: subject?.bankName ?? null,
          bankAccountMasked: maskAccount(subject?.bankAccountNumber ?? null),
          bankAccountHolder: subject?.bankAccountHolder ?? null,
        },
        issues: issues.rows.map(toIssue),
        log: log.map((entry) => ({
          id: entry.id,
          action: entry.action,
          resourceType: entry.resourceType,
          resourceId: entry.resourceId,
          actorEmail: entry.actorEmail,
          afterState: isRecord(entry.afterState) ? entry.afterState : null,
          createdAt: entry.createdAt.toISOString(),
        })),
      };
    });
  }

  async listIssues(dto: QueryTaxIssuesDto): Promise<TaxIssuePage> {
    const { rows, total } = await this.txManager.runAsAdmin('finance:tax-issues', (tx) =>
      this.repo.findIssuePage(
        {
          quarter: dto.quarter,
          status: dto.status,
          field: dto.field,
          page: dto.page,
          limit: dto.limit,
        },
        tx,
      ),
    );
    return { items: rows.map(toIssue), meta: toPageMeta(dto.page, dto.limit, total) };
  }

  /**
   * "Kiểm tra lại": checks every active shop, opens new issues and, with an
   * accountant as the resolver, closes open ones the data no longer shows.
   * One `FINANCE_TAX_VALIDATION_RUN` audit row records the run and the ids it
   * closed, in the same transaction as the writes.
   */
  async runValidation(quarter: string, actorId: string): Promise<TaxValidationRun> {
    return this.txManager.runAsAdmin('finance:tax-validate', async (tx) => {
      const { run, resolvedIssueIds } = await this.validate(quarter, tx, actorId);
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: null,
        action: FINANCE_AUDIT_ACTIONS.TAX_VALIDATION_RUN,
        resourceType: 'TaxValidationRun',
        resourceId: quarter,
        afterState: { ...run, resolvedIssueIds },
      });
      return run;
    });
  }

  /** The 4e sweep job: opens new issues only (a closed issue needs a user). */
  async sweepValidation(quarter: string): Promise<TaxValidationRun> {
    return this.txManager.runAsAdmin('finance:tax-validate-sweep', async (tx) => {
      const { run } = await this.validate(quarter, tx, null);
      return run;
    });
  }

  private async validate(
    quarter: string,
    tx: Tx,
    actorId: string | null,
  ): Promise<{ run: TaxValidationRun; resolvedIssueIds: string[] }> {
    const subjects = await this.repo.findTaxSubjects(tx);
    const detected = subjects.flatMap((subject) =>
      validateTaxSubject({
        entityType: subject.entityType,
        taxId: subject.taxId,
        addressProvince: subject.addressProvince,
        addressWard: subject.addressWard,
        addressDetail: subject.addressDetail,
        hasAcceptedApplication: subject.applicationId !== null,
        legalRepCccd: subject.legalRepCccd,
        bankCode: subject.bankCode,
        bankAccountNumber: subject.bankAccountNumber,
        bankAccountHolder: subject.bankAccountHolder,
      }).map((issue) => ({ ...issue, vendorId: subject.vendorId })),
    );

    const newIssueCount = await this.repo.insertIssues(quarter, detected, tx);

    let resolvedIssueIds: string[] = [];
    if (actorId !== null) {
      const stillThere = new Set(
        detected.map((issue) => `${issue.vendorId}|${issue.field}|${issue.issueCode}`),
      );
      const checked = new Set(subjects.map((subject) => subject.vendorId));
      const fixed = (await this.repo.findOpenIssueKeys(quarter, tx)).filter(
        (issue) =>
          checked.has(issue.vendorId) &&
          !stillThere.has(`${issue.vendorId}|${issue.field}|${issue.issueCode}`),
      );
      resolvedIssueIds = await this.repo.closeIssues(
        fixed.map((issue) => issue.id),
        'RESOLVED',
        'Tự đóng khi kiểm tra lại: dữ liệu đã hợp lệ',
        actorId,
        tx,
      );
    }

    return {
      run: {
        quarter,
        checkedVendorCount: subjects.length,
        newIssueCount,
        resolvedIssueCount: resolvedIssueIds.length,
        openIssueCount: await this.repo.countOpenIssues(quarter, tx),
      },
      resolvedIssueIds,
    };
  }

  async resolveIssue(id: string, dto: ResolveTaxIssueDto, actorId: string): Promise<TaxIssue> {
    return this.txManager.runAsAdmin('finance:tax-resolve-issue', async (tx) => {
      const issue = await this.repo.findIssue(id, tx);
      if (issue === undefined) throw new FinanceResourceNotFoundError('TaxValidationIssue', id);
      if (issue.status !== 'OPEN') {
        throw new FinanceStateConflictError('Vấn đề đã được xử lý', { status: issue.status });
      }
      await this.repo.closeIssues([id], dto.status, dto.note ?? null, actorId, tx);
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: issue.vendorId,
        action: FINANCE_AUDIT_ACTIONS.TAX_ISSUE_RESOLVED,
        resourceType: 'TaxValidationIssue',
        resourceId: id,
        beforeState: { status: 'OPEN' },
        afterState: {
          status: dto.status,
          note: dto.note ?? null,
          field: issue.field,
          issueCode: issue.issueCode,
          quarter: issue.periodQuarter,
        },
      });
      const after = await this.repo.findIssue(id, tx);
      if (after === undefined) throw new FinanceResourceNotFoundError('TaxValidationIssue', id);
      return toIssue(after);
    });
  }

  /**
   * The quarter's sheet, returned inline. Q54: Excel only.
   *
   * TODO(plan10-finance-tax-export-storage): `tax_exports` wants the file in
   * object storage (`storage_key` is required once COMPLETED), but
   * `StorageProvider` has no server-side put and `src/integrations/**` is not
   * this lane's. Until an adapter method exists, no `tax_exports` row is
   * written; the export is recorded in `audit_logs` (`FINANCE_TAX_EXPORTED`).
   */
  async createExport(dto: CreateTaxExportDto, actorId: string): Promise<FinanceFile> {
    return this.txManager.runAsAdmin('finance:tax-export', async (tx) => {
      const rows = (
        await this.repo.findAllReportRows(dto.quarter, quarterWindow(dto.quarter), tx)
      ).map(toReportRow);
      await insertFinanceAudit(tx, {
        actorId,
        vendorId: null,
        action: FINANCE_AUDIT_ACTIONS.TAX_EXPORTED,
        resourceType: 'TaxExport',
        resourceId: dto.quarter,
        afterState: { quarter: dto.quarter, format: dto.format, vendorCount: rows.length },
      });
      return {
        fileName: `ke-khai-thue-${dto.quarter}.xlsx`,
        mimeType: XLSX_MIME_TYPE,
        contentBase64: buildTaxSheet(dto.quarter, rows).toString('base64'),
        rowCount: rows.length,
      };
    });
  }
}

/** The quarter as `[00:00 of its first day, 00:00 of the next quarter)` in Vietnam. */
export function quarterWindow(quarter: string): Window {
  const { start, endExclusive } = quarterBounds(quarter);
  return {
    from: new Date(Date.parse(`${start}T00:00:00.000Z`) - FINANCE_UTC_OFFSET_MS),
    to: new Date(Date.parse(`${endExclusive}T00:00:00.000Z`) - FINANCE_UTC_OFFSET_MS),
  };
}

function joinAddress(row: TaxReportDbRow): string | null {
  const parts = [row.addressDetail, row.addressWard, row.addressDistrict, row.addressProvince]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '');
  return parts.length === 0 ? null : parts.join(', ');
}

export function toReportRow(row: TaxReportDbRow): TaxReportRow {
  const isHousehold = row.entityType === 'HOUSEHOLD_BUSINESS';
  return {
    vendorId: row.vendorId,
    vendorName: row.vendorName,
    entityType: row.entityType,
    taxId: row.taxId,
    address: joinAddress(row),
    revenueMinor: row.revenueMinor,
    orderCount: row.orderCount,
    commissionMinor: row.commissionMinor,
    vatWithheldMinor: isHousehold ? withholdingOf(row.revenueMinor, HOUSEHOLD_VAT_BPS) : 0,
    pitWithheldMinor: isHousehold ? withholdingOf(row.revenueMinor, HOUSEHOLD_PIT_BPS) : 0,
    openIssueCount: row.openIssueCount,
    openErrorCount: row.openErrorCount,
  };
}

export function summarise(quarter: string, rows: readonly TaxReportRow[]): TaxReport {
  return {
    quarter,
    totals: {
      vendorCount: rows.length,
      revenueMinor: rows.reduce((sum, row) => sum + row.revenueMinor, 0),
      vatWithheldMinor: rows.reduce((sum, row) => sum + row.vatWithheldMinor, 0),
      pitWithheldMinor: rows.reduce((sum, row) => sum + row.pitWithheldMinor, 0),
      vendorsWithErrors: rows.filter((row) => row.openErrorCount > 0).length,
    },
    rates: { vatBps: HOUSEHOLD_VAT_BPS, pitBps: HOUSEHOLD_PIT_BPS },
  };
}

export function buildTaxSheet(quarter: string, rows: readonly TaxReportRow[]): Buffer {
  return buildXlsx({
    name: `Thue ${quarter}`,
    header: [
      'STT',
      'Gian hàng',
      'Loại hình',
      'Mã số thuế',
      'Địa chỉ',
      'Số đơn',
      'Doanh thu (đ)',
      'Phí dịch vụ (đ)',
      'Thuế GTGT khấu trừ (đ)',
      'Thuế TNCN khấu trừ (đ)',
      'Lỗi dữ liệu chưa xử lý',
    ],
    rows: rows.map((row, index) => [
      index + 1,
      row.vendorName,
      row.entityType,
      row.taxId,
      row.address,
      row.orderCount,
      row.revenueMinor,
      row.commissionMinor,
      row.vatWithheldMinor,
      row.pitWithheldMinor,
      row.openIssueCount,
    ]),
    widths: [6, 32, 20, 16, 48, 8, 16, 16, 18, 18, 12],
  });
}

function toIssue(row: TaxIssueDbRow): TaxIssue {
  return {
    id: row.id,
    quarter: row.periodQuarter,
    vendor: { id: row.vendorId, name: row.vendorName },
    field: row.field,
    issueCode: row.issueCode,
    severity: row.severity,
    status: row.status,
    detail: row.detail,
    resolutionNote: row.resolutionNote,
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    detectedAt: row.detectedAt.toISOString(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
