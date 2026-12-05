import type {
  RawVendorInsightsOverview,
  VendorInsightsOverview,
  VendorRevenueComparison,
  VendorReviewHighlight,
} from './types';

function nullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function isStar(value: number): value is 1 | 2 | 3 | 4 | 5 {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

function toRevenueComparison(value: unknown): VendorRevenueComparison | null {
  if (typeof value !== 'object' || value === null) return null;
  if (
    'currentRevenueMinor' in value &&
    typeof value.currentRevenueMinor === 'number' &&
    'previousRevenueMinor' in value &&
    typeof value.previousRevenueMinor === 'number' &&
    'currentNetEarningMinor' in value &&
    typeof value.currentNetEarningMinor === 'number' &&
    'previousNetEarningMinor' in value &&
    typeof value.previousNetEarningMinor === 'number' &&
    'currentSubOrderCount' in value &&
    typeof value.currentSubOrderCount === 'number' &&
    'previousSubOrderCount' in value &&
    typeof value.previousSubOrderCount === 'number' &&
    'currentAovMinor' in value &&
    typeof value.currentAovMinor === 'number' &&
    'previousAovMinor' in value &&
    typeof value.previousAovMinor === 'number'
  ) {
    return {
      currentRevenueMinor: value.currentRevenueMinor,
      previousRevenueMinor: value.previousRevenueMinor,
      currentNetEarningMinor: value.currentNetEarningMinor,
      previousNetEarningMinor: value.previousNetEarningMinor,
      currentSubOrderCount: value.currentSubOrderCount,
      previousSubOrderCount: value.previousSubOrderCount,
      currentAovMinor: value.currentAovMinor,
      previousAovMinor: value.previousAovMinor,
    };
  }
  return null;
}

function toReviewHighlight(
  raw: RawVendorInsightsOverview['reviewsSummary']['topHelpful'][number],
): VendorReviewHighlight {
  return {
    id: raw.id,
    productId: raw.productId,
    productName: raw.productName,
    reviewerName: raw.reviewerName,
    rating: raw.rating,
    content: raw.content,
    helpfulCount: raw.helpfulCount,
    hasMedia: raw.hasMedia,
    vendorReply: nullableString(raw.vendorReply),
    createdAt: raw.createdAt,
  };
}

export function toVendorInsightsOverview(raw: RawVendorInsightsOverview): VendorInsightsOverview {
  return {
    currencyCode: raw.currencyCode,
    period: raw.period,
    previousPeriod: raw.previousPeriod,
    canViewRevenue: raw.canViewRevenue,
    revenueComparison: toRevenueComparison(raw.revenueComparison),
    categoryBreakdown: raw.categoryBreakdown.map((item) => ({
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      quantitySold: item.quantitySold,
      quantityShareBps: item.quantityShareBps,
      revenueMinor: nullableNumber(item.revenueMinor),
      revenueShareBps: nullableNumber(item.revenueShareBps),
    })),
    ocopStarBreakdown: raw.ocopStarBreakdown.map((item) => ({
      starRating: item.starRating,
      quantitySold: item.quantitySold,
      quantityShareBps: item.quantityShareBps,
      revenueMinor: nullableNumber(item.revenueMinor),
      revenueShareBps: nullableNumber(item.revenueShareBps),
    })),
    promoChannelBreakdown: raw.promoChannelBreakdown.map((item) => ({
      channel: item.channel,
      quantitySold: item.quantitySold,
      quantityShareBps: item.quantityShareBps,
      revenueMinor: nullableNumber(item.revenueMinor),
      revenueShareBps: nullableNumber(item.revenueShareBps),
    })),
    topProducts: raw.topProducts.map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      productName: item.productName,
      variantName: item.variantName,
      sku: item.sku,
      thumbnailUrl: nullableString(item.thumbnailUrl),
      ocopStarRating: nullableNumber(item.ocopStarRating),
      quantitySold: item.quantitySold,
      orderCount: item.orderCount,
      stockQuantity: item.stockQuantity,
      daysOfCover: nullableNumber(item.daysOfCover),
      isLowStock: item.isLowStock,
      quantityShareBps: item.quantityShareBps,
      revenueMinor: nullableNumber(item.revenueMinor),
      revenueShareBps: nullableNumber(item.revenueShareBps),
    })),
    fulfillmentFunnel: raw.fulfillmentFunnel,
    reviewsSummary: {
      totalReviews: raw.reviewsSummary.totalReviews,
      averageRatingBps: raw.reviewsSummary.averageRatingBps,
      repliedCount: raw.reviewsSummary.repliedCount,
      replyRateBps: raw.reviewsSummary.replyRateBps,
      distribution: raw.reviewsSummary.distribution
        .filter((entry): entry is { stars: 1 | 2 | 3 | 4 | 5; count: number; shareBps: number } =>
          isStar(entry.stars),
        )
        .map((entry) => ({
          stars: entry.stars,
          count: entry.count,
          shareBps: entry.shareBps,
        })),
      topHelpful: raw.reviewsSummary.topHelpful.map(toReviewHighlight),
      needsReply: raw.reviewsSummary.needsReply.map(toReviewHighlight),
    },
  };
}
