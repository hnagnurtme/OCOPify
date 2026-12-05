import { Inject, Injectable, Optional } from '@nestjs/common';

import type { PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import { AppConfig } from '@/config/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { RedisService } from '@/core/redis/redis.service.js';

import { AdminDashboardAnalyticsRepository } from './admin-dashboard-analytics.repository.js';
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
  DashboardAnalytics,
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
    @Optional()
    @Inject(AdminDashboardAnalyticsRepository)
    private readonly analyticsRepo?: AdminDashboardAnalyticsRepository,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
    @Optional() @Inject(AppConfig) private readonly config?: AppConfig,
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

  async getAnalytics(
    dto: QueryDashboardSummaryDto,
    user: AuthContext,
  ): Promise<DashboardAnalytics> {
    const period = resolvePeriod(dto.from, dto.to, new Date());
    const previous = previousPeriodOf(period);
    const cacheKey = `insights:v1:admin:analytics:${period.from.toISOString()}:${period.to.toISOString()}`;

    if (this.config !== undefined && this.config.nodeEnv !== 'test' && this.redis !== undefined) {
      try {
        await this.redis.connectIfNeeded();
        const cached = await this.redis.get(cacheKey);
        if (cached !== null) {
          return JSON.parse(cached) as DashboardAnalytics;
        }
      } catch {
        // Cache faults fall back cleanly to Postgres.
      }
    }

    const repo = this.analyticsRepo;
    if (repo === undefined) {
      throw new Error('AdminDashboardAnalyticsRepository is not wired');
    }

    const result = await this.txManager.runAsAdmin(user.id, async (tx) => {
      const [
        currentFin,
        prevFin,
        escrow,
        rawCategories,
        rawStars,
        rawRegions,
        rawPayments,
        funnel,
        rawTopProducts,
        rawTopVendors,
        reviewPulse,
        topRatedProducts,
        lowRatedAlerts,
        cancelReasons,
        disputeReasons,
      ] = await Promise.all([
        repo.findPeriodFinancials(period, tx),
        repo.findPeriodFinancials(previous, tx),
        repo.findEscrowLiability(tx),
        repo.findCategoryBreakdown(period, tx),
        repo.findOcopStarBreakdown(period, tx),
        repo.findRegionalBreakdown(period, 6, tx),
        repo.findPaymentMix(period, tx),
        repo.findConversionFunnel(period, tx),
        repo.findTopProducts(period, 5, tx),
        repo.findTopVendors(period, 5, tx),
        repo.findReviewPulse(tx),
        repo.findTopBayesianRatedProducts(3, tx),
        repo.findLowRatedProductAlerts(period, 3, tx),
        repo.findCancelInitiatorBreakdown(period, tx),
        repo.findDisputeReasonBreakdown(period, tx),
      ]);

      const totalItemGmv = rawCategories.reduce((sum, item) => sum + item.gmvMinor, 0);
      const headCats = rawCategories.slice(0, 5);
      const tailCats = rawCategories.slice(5);
      const mergedCategories =
        tailCats.length === 0
          ? headCats
          : [
              ...headCats,
              {
                categoryId: 'other',
                categoryName: 'Danh mục khác',
                gmvMinor: tailCats.reduce((sum, item) => sum + item.gmvMinor, 0),
                quantitySold: tailCats.reduce((sum, item) => sum + item.quantitySold, 0),
                orderCount: tailCats.reduce((sum, item) => sum + item.orderCount, 0),
              },
            ];

      const starTotalGmv = rawStars.reduce((sum, item) => sum + item.gmvMinor, 0);
      const paymentTotalOrders = rawPayments.reduce((sum, item) => sum + item.subOrderCount, 0);
      const paymentTotalGmv = rawPayments.reduce((sum, item) => sum + item.gmvMinor, 0);
      const cancelTotal = cancelReasons.reduce((sum, item) => sum + item.count, 0);
      const disputeTotal = disputeReasons.reduce((sum, item) => sum + item.count, 0);
      const platformGmvBase = Math.max(currentFin.gmvMinor, totalItemGmv);

      const starBuckets: { stars: 1 | 2 | 3 | 4 | 5; count: number }[] = [
        { stars: 5, count: reviewPulse.star5 },
        { stars: 4, count: reviewPulse.star4 },
        { stars: 3, count: reviewPulse.star3 },
        { stars: 2, count: reviewPulse.star2 },
        { stars: 1, count: reviewPulse.star1 },
      ];

      return {
        currencyCode: CURRENCY_CODE,
        period: toPeriodView(period),
        previousPeriod: toPeriodView(previous),
        financials: {
          commissionMinor: currentFin.commissionMinor,
          previousCommissionMinor: prevFin.commissionMinor,
          currentAovMinor: toAov(currentFin.gmvMinor, currentFin.revenueOrderCount),
          previousAovMinor: toAov(prevFin.gmvMinor, prevFin.revenueOrderCount),
          escrowHoldingMinor: escrow.holdingMinor,
          escrowFrozenMinor: escrow.frozenMinor,
        },
        categoryBreakdown: mergedCategories.map((item) => ({
          ...item,
          gmvShareBps: toBps(item.gmvMinor, totalItemGmv),
        })),
        ocopStarBreakdown: rawStars.map((item) => ({
          ...item,
          gmvShareBps: toBps(item.gmvMinor, starTotalGmv),
        })),
        regionalBreakdown: rawRegions.map((item) => ({
          ...item,
          gmvShareBps: toBps(item.gmvMinor, totalItemGmv),
        })),
        paymentMix: rawPayments.map((item) => ({
          ...item,
          orderShareBps: toBps(item.subOrderCount, paymentTotalOrders),
          gmvShareBps: toBps(item.gmvMinor, paymentTotalGmv),
          cancellationRateBps: toBps(item.cancelledCount, item.subOrderCount),
        })),
        conversionFunnel: funnel,
        topProducts: rawTopProducts.map((item) => ({
          ...item,
          gmvShareBps: toBps(item.gmvMinor, totalItemGmv),
        })),
        topVendors: rawTopVendors.map((item) => ({
          ...item,
          gmvShareBps: toBps(item.gmvMinor, platformGmvBase),
        })),
        reviewsPulse: {
          totalReviews: reviewPulse.totalReviews,
          averageRatingBps:
            reviewPulse.totalReviews > 0
              ? Math.round((reviewPulse.ratingSum * 100) / reviewPulse.totalReviews)
              : 0,
          mediaReviews: reviewPulse.mediaReviews,
          mediaRateBps: toBps(reviewPulse.mediaReviews, reviewPulse.totalReviews),
          distribution: starBuckets.map((entry) => ({
            stars: entry.stars,
            count: entry.count,
            shareBps: toBps(entry.count, reviewPulse.totalReviews),
          })),
          topRatedProducts,
          lowRatedAlerts,
        },
        lossBreakdown: {
          byCancelInitiator: cancelReasons.map((item) => ({
            initiator: item.initiator,
            count: item.count,
            shareBps: toBps(item.count, cancelTotal),
          })),
          byDisputeReason: disputeReasons.map((item) => ({
            reasonCode: item.reasonCode,
            count: item.count,
            claimedAmountMinor: item.claimedAmountMinor,
            shareBps: toBps(item.count, disputeTotal),
          })),
        },
      };
    });

    if (this.config !== undefined && this.config.nodeEnv !== 'test' && this.redis !== undefined) {
      try {
        await this.redis.setWithTtl(cacheKey, JSON.stringify(result), 120);
      } catch {
        // Ignore cache write errors.
      }
    }

    return result;
  }
}

function toBps(numerator: number, denominator: number): number {
  if (denominator <= 0 || numerator <= 0) return 0;
  return Math.round((numerator * 10_000) / denominator);
}

function toAov(gmvMinor: number, count: number): number {
  if (count <= 0) return 0;
  return Math.round(gmvMinor / count);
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
