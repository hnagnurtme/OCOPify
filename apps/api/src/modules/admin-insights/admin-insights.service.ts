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
  toCertificationExpiryRow,
  toDashboardTotals,
  toVendorOperationRow,
} from './admin-insights.mapper.js';
import { AdminInsightsRepository, type Period } from './admin-insights.repository.js';
import type {
  CertificationExpiryRow,
  CertificationExpiryStats,
  DashboardRevenueSeries,
  DashboardSummary,
  VendorOperationRow,
  VendorOperationsStats,
} from './admin-insights.response.js';
import type {
  QueryCertificationExpiriesDto,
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

  async listVendorOperations(
    dto: QueryVendorOperationsDto,
    user: AuthContext,
  ): Promise<VendorOperationsPage> {
    const window = windowOf(dto.windowDays, new Date());

    const { rows, total } = await this.txManager.runAsAdmin(user.id, (tx) =>
      this.repo.findVendorOperationPage(
        window,
        { q: dto.q, level: dto.level, page: dto.page, limit: dto.limit },
        tx,
      ),
    );

    return {
      items: rows.map(toVendorOperationRow),
      meta: {
        ...toPageMeta(dto.page, dto.limit, total),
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

    const { rows, total } = await this.txManager.runAsAdmin(user.id, (tx) =>
      this.repo.findCertificationPage(
        { now, withinDays: dto.withinDays, state: dto.state, q: dto.q },
        dto.kind === undefined ? CERTIFICATION_KINDS : [dto.kind],
        { page: dto.page, limit: dto.limit },
        tx,
      ),
    );

    return {
      items: rows.map((row) => toCertificationExpiryRow(row, now)),
      meta: toPageMeta(dto.page, dto.limit, total),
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
