import { Inject, Injectable } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  CERTIFICATION_KINDS,
  CURRENCY_CODE,
  DEFAULT_PERIOD_DAYS,
  DISCIPLINE_THRESHOLDS,
  MAX_PERIOD_DAYS,
  MS_PER_DAY,
  ADMIN_TIME_ZONE,
  type DisciplineLevel,
} from './admin-insights.constants.js';
import {
  compareVendorOperationRows,
  toCertificationExpiryRow,
  toDashboardTotals,
  toVendorOperationRow,
} from './admin-insights.mapper.js';
import { AdminInsightsRepository, type Period } from './admin-insights.repository.js';
import type {
  CertificationExpiryRow,
  CertificationExpiryStats,
  DashboardAccounting,
  DashboardRevenueSeries,
  DashboardSummary,
  VendorOperationRow,
  VendorOperationsStats,
} from './admin-insights.response.js';
import type {
  QueryCertificationExpiriesDto,
  QueryDashboardAccountingDto,
  QueryDashboardRevenueSeriesDto,
  QueryDashboardSummaryDto,
  QueryVendorOperationsDto,
  QueryVendorOperationsStatsDto,
} from './dto/index.js';
import { AdminInsightsPeriodTooLongError } from './errors/admin-insights.errors.js';

export interface VendorOperationsPage {
  items: VendorOperationRow[];
  meta: PaginationMeta & {
    windowDays: number;
    window: { from: string; to: string };
    thresholds: typeof DISCIPLINE_THRESHOLDS;
  };
}

export interface CertificationExpiryPage {
  items: CertificationExpiryRow[];
  meta: PaginationMeta;
}

/**
 * Platform-admin dashboards — read-only, by construction. The controllers
 * carry `can('manage', 'all')` at class level (layer 1); every read here runs
 * inside `runAsAdmin`, whose `admin` RLS branch is layer 3
 * (`plan/09-platform-admin.md` §3 "Quy ước chung").
 */
@Injectable()
export class AdminInsightsService {
  constructor(
    @Inject(AdminInsightsRepository) private readonly repo: AdminInsightsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  async getSummary(dto: QueryDashboardSummaryDto, user: AuthContext): Promise<DashboardSummary> {
    const period = resolvePeriod(dto.from, dto.to, new Date());
    const previous = previousPeriodOf(period);

    return this.txManager.runAsAdmin(user.id, async (tx) => {
      const [current, before] = await Promise.all([
        this.repo.findSummaryTotals(period, tx),
        this.repo.findSummaryTotals(previous, tx),
      ]);

      return {
        currencyCode: CURRENCY_CODE,
        period: toPeriodView(period),
        previousPeriod: toPeriodView(previous),
        current: toDashboardTotals(current),
        previous: toDashboardTotals(before),
      };
    });
  }

  async getRevenueSeries(
    dto: QueryDashboardRevenueSeriesDto,
    user: AuthContext,
  ): Promise<DashboardRevenueSeries> {
    const period = resolvePeriod(dto.from, dto.to, new Date());

    return this.txManager.runAsAdmin(user.id, async (tx) => {
      const points = await this.repo.findRevenueSeries(period, dto.granularity, tx);

      return {
        currencyCode: CURRENCY_CODE,
        period: toPeriodView(period),
        granularity: dto.granularity,
        timeZone: ADMIN_TIME_ZONE,
        points,
      };
    });
  }

  async getAccounting(
    dto: QueryDashboardAccountingDto,
    user: AuthContext,
  ): Promise<DashboardAccounting> {
    const period = resolvePeriod(dto.from, dto.to, new Date());

    return this.txManager.runAsAdmin(user.id, async (tx) => ({
      currencyCode: CURRENCY_CODE,
      period: toPeriodView(period),
      ...(await this.repo.findAccounting(period, tx)),
    }));
  }

  async listVendorOperations(
    dto: QueryVendorOperationsDto,
    user: AuthContext,
  ): Promise<VendorOperationsPage> {
    const window = windowOf(dto.windowDays, new Date());

    const rows = await this.txManager.runAsAdmin(user.id, (tx) =>
      this.repo.findVendorOperationRows(window, dto.q, tx),
    );

    const matching = rows
      .map(toVendorOperationRow)
      .filter((row) => dto.level === undefined || row.disciplineLevel === dto.level)
      .sort(compareVendorOperationRows);

    const start = (dto.page - 1) * dto.limit;

    return {
      items: matching.slice(start, start + dto.limit),
      meta: {
        ...toPageMeta(dto.page, dto.limit, matching.length),
        windowDays: dto.windowDays,
        window: toPeriodView(window),
        thresholds: DISCIPLINE_THRESHOLDS,
      },
    };
  }

  async getVendorOperationsStats(
    dto: QueryVendorOperationsStatsDto,
    user: AuthContext,
  ): Promise<VendorOperationsStats> {
    const window = windowOf(dto.windowDays, new Date());

    const rows = await this.txManager.runAsAdmin(user.id, (tx) =>
      this.repo.findVendorOperationRows(window, undefined, tx),
    );

    const counts: Record<DisciplineLevel, number> = {
      NORMAL: 0,
      WARNING: 0,
      VIOLATION: 0,
      INSUFFICIENT_DATA: 0,
    };
    for (const row of rows) counts[toVendorOperationRow(row).disciplineLevel] += 1;

    return {
      windowDays: dto.windowDays,
      window: toPeriodView(window),
      thresholds: DISCIPLINE_THRESHOLDS,
      total: rows.length,
      counts,
    };
  }

  async listCertificationExpiries(
    dto: QueryCertificationExpiriesDto,
    user: AuthContext,
  ): Promise<CertificationExpiryPage> {
    const now = new Date();

    const rows = await this.txManager.runAsAdmin(user.id, (tx) =>
      this.repo.findCertificationRows(
        { now, withinDays: dto.withinDays, state: dto.state, q: dto.q },
        dto.kind === undefined ? CERTIFICATION_KINDS : [dto.kind],
        tx,
      ),
    );

    // Soonest-to-lapse first; the already-expired lead, oldest lapse on top.
    const sorted = [...rows].sort(
      (a, b) => a.expiresAt.getTime() - b.expiresAt.getTime() || a.id.localeCompare(b.id),
    );
    const start = (dto.page - 1) * dto.limit;

    return {
      items: sorted
        .slice(start, start + dto.limit)
        .map((row) => toCertificationExpiryRow(row, now)),
      meta: toPageMeta(dto.page, dto.limit, sorted.length),
    };
  }

  async getCertificationExpiryStats(user: AuthContext): Promise<CertificationExpiryStats> {
    const now = new Date();

    return this.txManager.runAsAdmin(user.id, (tx) => this.repo.findCertificationStats(now, tx));
  }
}

/**
 * A half-open window `[from, to)`. Defaults to the last thirty days ending
 * now; a reversed pair is swapped rather than refused, like the shop-side
 * `vendor-finance`.
 */
export function resolvePeriod(from: string | undefined, to: string | undefined, now: Date): Period {
  const end = to === undefined ? now : new Date(to);
  const start =
    from === undefined
      ? new Date(end.getTime() - DEFAULT_PERIOD_DAYS * MS_PER_DAY)
      : new Date(from);
  const period =
    start.getTime() <= end.getTime() ? { from: start, to: end } : { from: end, to: start };

  if (period.to.getTime() - period.from.getTime() > MAX_PERIOD_DAYS * MS_PER_DAY) {
    throw new AdminInsightsPeriodTooLongError(MAX_PERIOD_DAYS);
  }

  return period;
}

/** The window of equal length that ends exactly where `period` starts. */
export function previousPeriodOf(period: Period): Period {
  const span = period.to.getTime() - period.from.getTime();
  return { from: new Date(period.from.getTime() - span), to: period.from };
}

function windowOf(windowDays: number, now: Date): Period {
  return { from: new Date(now.getTime() - windowDays * MS_PER_DAY), to: now };
}

function toPeriodView(period: Period): { from: string; to: string } {
  return { from: period.from.toISOString(), to: period.to.toISOString() };
}

function toPageMeta(page: number, limit: number, total: number): PaginationMeta {
  return { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) };
}
