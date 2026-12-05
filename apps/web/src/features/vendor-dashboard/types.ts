import type { components } from '@repo/api-contract';

export type RawVendorInsightsOverview =
  components['schemas']['VendorInsightsOverviewResponseDto']['data'];

export interface VendorRevenueComparison {
  currentRevenueMinor: number;
  previousRevenueMinor: number;
  currentNetEarningMinor: number;
  previousNetEarningMinor: number;
  currentSubOrderCount: number;
  previousSubOrderCount: number;
  currentAovMinor: number;
  previousAovMinor: number;
}

export interface VendorCategorySlice {
  categoryId: string;
  categoryName: string;
  quantitySold: number;
  quantityShareBps: number;
  revenueMinor: number | null;
  revenueShareBps: number | null;
}

export interface VendorOcopStarSlice {
  starRating: number;
  quantitySold: number;
  quantityShareBps: number;
  revenueMinor: number | null;
  revenueShareBps: number | null;
}

export interface VendorPromoChannelSlice {
  channel: 'FLASH_SALE' | 'VENDOR_VOUCHER' | 'REGULAR';
  quantitySold: number;
  quantityShareBps: number;
  revenueMinor: number | null;
  revenueShareBps: number | null;
}

export interface VendorTopProduct {
  productId: string;
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  thumbnailUrl: string | null;
  ocopStarRating: number | null;
  quantitySold: number;
  orderCount: number;
  stockQuantity: number;
  daysOfCover: number | null;
  isLowStock: boolean;
  quantityShareBps: number;
  revenueMinor: number | null;
  revenueShareBps: number | null;
}

export interface VendorReviewHighlight {
  id: string;
  productId: string;
  productName: string;
  reviewerName: string;
  rating: number;
  content: string;
  helpfulCount: number;
  hasMedia: boolean;
  vendorReply: string | null;
  createdAt: string;
}

export interface VendorInsightsOverview {
  currencyCode: string;
  period: { from: string; to: string };
  previousPeriod: { from: string; to: string };
  canViewRevenue: boolean;
  revenueComparison: VendorRevenueComparison | null;
  categoryBreakdown: VendorCategorySlice[];
  ocopStarBreakdown: VendorOcopStarSlice[];
  promoChannelBreakdown: VendorPromoChannelSlice[];
  topProducts: VendorTopProduct[];
  fulfillmentFunnel: RawVendorInsightsOverview['fulfillmentFunnel'];
  reviewsSummary: {
    totalReviews: number;
    averageRatingBps: number;
    repliedCount: number;
    replyRateBps: number;
    distribution: { stars: 1 | 2 | 3 | 4 | 5; count: number; shareBps: number }[];
    topHelpful: VendorReviewHighlight[];
    needsReply: VendorReviewHighlight[];
  };
}
