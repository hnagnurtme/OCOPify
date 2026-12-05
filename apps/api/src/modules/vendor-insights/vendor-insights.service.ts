import { subject } from '@casl/ability';
import { Inject, Injectable, Optional } from '@nestjs/common';

import { defineAbilityFor } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import { AppConfig } from '@/config/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { RedisService } from '@/core/redis/redis.service.js';

import type { QueryVendorInsightsOverviewDto } from './dto/index.js';
import {
  VendorInsightsContextRequiredError,
  VendorInsightsForbiddenError,
  VendorInsightsPeriodTooLongError,
} from './errors/vendor-insights.errors.js';
import {
  VendorInsightsRepository,
  type InsightsPeriod,
  type RawReviewHighlightRow,
} from './vendor-insights.repository.js';
import type { VendorInsightsOverview } from './vendor-insights.response.js';

const CURRENCY_CODE = 'VND';
const DEFAULT_PERIOD_DAYS = 30;
const MAX_PERIOD_DAYS = 366;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const TOP_PRODUCTS_LIMIT = 5;
const REVIEW_HIGHLIGHTS_LIMIT = 3;
const MAX_CATEGORY_SLICES = 5;
const LOW_STOCK_THRESHOLD_UNITS = 10;
const LOW_STOCK_COVER_DAYS = 7;
const CACHE_TTL_SECONDS = 60;
const BPS_SCALE = 10_000;

function toBps(numerator: number, denominator: number): number {
  if (denominator <= 0 || numerator <= 0) return 0;
  return Math.round((numerator * BPS_SCALE) / denominator);
}

function toAovMinor(revenueMinor: number, count: number): number {
  if (count <= 0) return 0;
  return Math.round(revenueMinor / count);
}

function mapReviewHighlight(row: RawReviewHighlightRow) {
  return {
    id: row.id,
    productId: row.productId,
    productName: row.productName,
    reviewerName: row.reviewerName,
    rating: row.rating,
    content: row.content,
    helpfulCount: row.helpfulCount,
    hasMedia: row.mediaCount > 0,
    vendorReply: row.vendorReply,
    createdAt: row.createdAt.toISOString(),
  };
}

export function resolveInsightsPeriod(
  from: string | undefined,
  to: string | undefined,
  now: Date = new Date(),
): InsightsPeriod {
  const end = to === undefined ? now : new Date(to);
  const start =
    from === undefined
      ? new Date(end.getTime() - DEFAULT_PERIOD_DAYS * MS_PER_DAY)
      : new Date(from);
  const period =
    start.getTime() <= end.getTime() ? { from: start, to: end } : { from: end, to: start };

  if (period.to.getTime() - period.from.getTime() > MAX_PERIOD_DAYS * MS_PER_DAY) {
    throw new VendorInsightsPeriodTooLongError(MAX_PERIOD_DAYS);
  }

  return period;
}

export function previousInsightsPeriodOf(period: InsightsPeriod): InsightsPeriod {
  const span = period.to.getTime() - period.from.getTime();
  return { from: new Date(period.from.getTime() - span), to: period.from };
}

@Injectable()
export class VendorInsightsService {
  constructor(
    @Inject(VendorInsightsRepository) private readonly repo: VendorInsightsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
    @Optional() @Inject(AppConfig) private readonly config?: AppConfig,
  ) {}

  async getOverview(
    dto: QueryVendorInsightsOverviewDto,
    user: AuthContext,
  ): Promise<VendorInsightsOverview> {
    const { vendorId, canViewRevenue } = this.resolveAccess(user);
    const period = resolveInsightsPeriod(dto.from, dto.to, new Date());
    const previousPeriod = previousInsightsPeriodOf(period);
    const cacheKey = `insights:v1:vendor:${vendorId}:${canViewRevenue ? 'money' : 'ops'}:${period.from.toISOString()}:${period.to.toISOString()}`;

    if (this.shouldCache() && this.redis !== undefined) {
      try {
        await this.redis.connectIfNeeded();
        const cached = await this.redis.get(cacheKey);
        if (cached !== null) {
          return JSON.parse(cached) as VendorInsightsOverview;
        }
      } catch {
        // Cache faults never fail business reads.
      }
    }

    const result = await this.txManager.runInVendorContext(vendorId, async (tx) => {
      const [
        currentTotals,
        previousTotals,
        rawCategories,
        rawStars,
        rawPromos,
        rawTopProducts,
        funnel,
        reviewStats,
        topHelpful,
        needsReply,
      ] = await Promise.all([
        canViewRevenue ? this.repo.sumRevenueTotals(vendorId, period, tx) : Promise.resolve(null),
        canViewRevenue
          ? this.repo.sumRevenueTotals(vendorId, previousPeriod, tx)
          : Promise.resolve(null),
        this.repo.findCategoryBreakdown(vendorId, period, tx),
        this.repo.findOcopStarBreakdown(vendorId, period, tx),
        this.repo.findPromoChannelBreakdown(vendorId, period, tx),
        this.repo.findTopProducts(vendorId, period, TOP_PRODUCTS_LIMIT, tx),
        this.repo.findFulfillmentFunnel(vendorId, period, tx),
        this.repo.findReviewStats(vendorId, tx),
        this.repo.findTopHelpfulReviews(vendorId, REVIEW_HIGHLIGHTS_LIMIT, tx),
        this.repo.findUnrepliedLowReviews(vendorId, REVIEW_HIGHLIGHTS_LIMIT, tx),
      ]);

      const totalQty = rawCategories.reduce((sum, item) => sum + item.quantitySold, 0);
      const totalItemRevenue = rawCategories.reduce((sum, item) => sum + item.revenueMinor, 0);
      const periodDays = Math.max(1, (period.to.getTime() - period.from.getTime()) / MS_PER_DAY);

      const headCategories = rawCategories.slice(0, MAX_CATEGORY_SLICES);
      const tailCategories = rawCategories.slice(MAX_CATEGORY_SLICES);
      const mergedCategories =
        tailCategories.length === 0
          ? headCategories
          : [
              ...headCategories,
              {
                categoryId: 'other',
                categoryName: 'Danh mục khác',
                quantitySold: tailCategories.reduce((sum, item) => sum + item.quantitySold, 0),
                revenueMinor: tailCategories.reduce((sum, item) => sum + item.revenueMinor, 0),
              },
            ];

      const categoryBreakdown = mergedCategories.map((item) => ({
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        quantitySold: item.quantitySold,
        quantityShareBps: toBps(item.quantitySold, totalQty),
        revenueMinor: canViewRevenue ? item.revenueMinor : null,
        revenueShareBps: canViewRevenue ? toBps(item.revenueMinor, totalItemRevenue) : null,
      }));

      const starTotalQty = rawStars.reduce((sum, item) => sum + item.quantitySold, 0);
      const starTotalRev = rawStars.reduce((sum, item) => sum + item.revenueMinor, 0);
      const ocopStarBreakdown = rawStars.map((item) => ({
        starRating: item.starRating,
        quantitySold: item.quantitySold,
        quantityShareBps: toBps(item.quantitySold, starTotalQty),
        revenueMinor: canViewRevenue ? item.revenueMinor : null,
        revenueShareBps: canViewRevenue ? toBps(item.revenueMinor, starTotalRev) : null,
      }));

      const promoTotalQty = rawPromos.reduce((sum, item) => sum + item.quantitySold, 0);
      const promoTotalRev = rawPromos.reduce((sum, item) => sum + item.revenueMinor, 0);
      const promoChannelBreakdown = rawPromos.map((item) => ({
        channel: item.channel,
        quantitySold: item.quantitySold,
        quantityShareBps: toBps(item.quantitySold, promoTotalQty),
        revenueMinor: canViewRevenue ? item.revenueMinor : null,
        revenueShareBps: canViewRevenue ? toBps(item.revenueMinor, promoTotalRev) : null,
      }));

      const topProducts = rawTopProducts.map((item) => {
        const dailyVelocity = item.quantitySold / periodDays;
        const daysOfCover =
          dailyVelocity > 0 ? Math.min(999, Math.floor(item.stockQuantity / dailyVelocity)) : null;
        const isLowStock =
          item.stockQuantity <= LOW_STOCK_THRESHOLD_UNITS ||
          (daysOfCover !== null && daysOfCover <= LOW_STOCK_COVER_DAYS);

        return {
          productId: item.productId,
          variantId: item.variantId,
          productName: item.productName,
          variantName: item.variantName,
          sku: item.sku,
          thumbnailUrl: item.thumbnailUrl,
          ocopStarRating: item.ocopStarRating,
          quantitySold: item.quantitySold,
          orderCount: item.orderCount,
          stockQuantity: item.stockQuantity,
          daysOfCover,
          isLowStock,
          quantityShareBps: toBps(item.quantitySold, totalQty),
          revenueMinor: canViewRevenue ? item.revenueMinor : null,
          revenueShareBps: canViewRevenue ? toBps(item.revenueMinor, totalItemRevenue) : null,
        };
      });

      const averageRatingBps =
        reviewStats.totalReviews > 0
          ? Math.round((reviewStats.ratingSum * 100) / reviewStats.totalReviews)
          : 0;

      const starCounts: { stars: 1 | 2 | 3 | 4 | 5; count: number }[] = [
        { stars: 5, count: reviewStats.star5 },
        { stars: 4, count: reviewStats.star4 },
        { stars: 3, count: reviewStats.star3 },
        { stars: 2, count: reviewStats.star2 },
        { stars: 1, count: reviewStats.star1 },
      ];

      return {
        currencyCode: CURRENCY_CODE,
        period: { from: period.from.toISOString(), to: period.to.toISOString() },
        previousPeriod: {
          from: previousPeriod.from.toISOString(),
          to: previousPeriod.to.toISOString(),
        },
        canViewRevenue,
        revenueComparison:
          canViewRevenue && currentTotals !== null && previousTotals !== null
            ? {
                currentRevenueMinor: currentTotals.revenueMinor,
                previousRevenueMinor: previousTotals.revenueMinor,
                currentNetEarningMinor: currentTotals.netEarningMinor,
                previousNetEarningMinor: previousTotals.netEarningMinor,
                currentSubOrderCount: currentTotals.subOrderCount,
                previousSubOrderCount: previousTotals.subOrderCount,
                currentAovMinor: toAovMinor(
                  currentTotals.revenueMinor,
                  currentTotals.subOrderCount,
                ),
                previousAovMinor: toAovMinor(
                  previousTotals.revenueMinor,
                  previousTotals.subOrderCount,
                ),
              }
            : null,
        categoryBreakdown,
        ocopStarBreakdown,
        promoChannelBreakdown,
        topProducts,
        fulfillmentFunnel: funnel,
        reviewsSummary: {
          totalReviews: reviewStats.totalReviews,
          averageRatingBps,
          repliedCount: reviewStats.repliedCount,
          replyRateBps: toBps(reviewStats.repliedCount, reviewStats.totalReviews),
          distribution: starCounts.map((entry) => ({
            stars: entry.stars,
            count: entry.count,
            shareBps: toBps(entry.count, reviewStats.totalReviews),
          })),
          topHelpful: topHelpful.map(mapReviewHighlight),
          needsReply: needsReply.map(mapReviewHighlight),
        },
      };
    });

    if (this.shouldCache() && this.redis !== undefined) {
      try {
        await this.redis.setWithTtl(cacheKey, JSON.stringify(result), CACHE_TTL_SECONDS);
      } catch {
        // Ignore cache write errors.
      }
    }

    return result;
  }

  private shouldCache(): boolean {
    return this.config !== undefined && this.config.nodeEnv !== 'test';
  }

  private resolveAccess(user: AuthContext): { vendorId: string; canViewRevenue: boolean } {
    const vendorId = user.activeVendorId;
    if (vendorId === undefined || vendorId === '') {
      throw new VendorInsightsContextRequiredError();
    }

    const ability = defineAbilityFor(user);
    const canReadShopWork = ability.can(
      'manage',
      subject('Order', { id: vendorId, vendorId, customerId: '' }),
    );
    if (!canReadShopWork) {
      throw new VendorInsightsForbiddenError();
    }

    const canViewRevenue = ability.can('manage', subject('Payout', { id: vendorId, vendorId }));
    return { vendorId, canViewRevenue };
  }
}
