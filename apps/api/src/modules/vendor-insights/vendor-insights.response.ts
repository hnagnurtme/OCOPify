import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const PeriodSchema = z.object({
  from: z.string(),
  to: z.string(),
});

export const VendorRevenueComparisonSchema = z.object({
  currentRevenueMinor: z.number().int(),
  previousRevenueMinor: z.number().int(),
  currentNetEarningMinor: z.number().int(),
  previousNetEarningMinor: z.number().int(),
  currentSubOrderCount: z.number().int(),
  previousSubOrderCount: z.number().int(),
  currentAovMinor: z.number().int(),
  previousAovMinor: z.number().int(),
});

export const VendorCategorySliceSchema = z.object({
  categoryId: z.string(),
  categoryName: z.string(),
  quantitySold: z.number().int(),
  quantityShareBps: z.number().int(),
  revenueMinor: z.union([z.number().int(), z.null()]),
  revenueShareBps: z.union([z.number().int(), z.null()]),
});

export const VendorOcopStarSliceSchema = z.object({
  starRating: z.number().int(),
  quantitySold: z.number().int(),
  quantityShareBps: z.number().int(),
  revenueMinor: z.union([z.number().int(), z.null()]),
  revenueShareBps: z.union([z.number().int(), z.null()]),
});

export const VendorPromoChannelSliceSchema = z.object({
  channel: z.enum(['FLASH_SALE', 'VENDOR_VOUCHER', 'REGULAR']),
  quantitySold: z.number().int(),
  quantityShareBps: z.number().int(),
  revenueMinor: z.union([z.number().int(), z.null()]),
  revenueShareBps: z.union([z.number().int(), z.null()]),
});

export const VendorTopProductItemSchema = z.object({
  productId: z.string(),
  variantId: z.string(),
  productName: z.string(),
  variantName: z.string(),
  sku: z.string(),
  thumbnailUrl: z.union([z.string(), z.null()]),
  ocopStarRating: z.union([z.number().int(), z.null()]),
  quantitySold: z.number().int(),
  orderCount: z.number().int(),
  stockQuantity: z.number().int(),
  daysOfCover: z.union([z.number().int(), z.null()]),
  isLowStock: z.boolean(),
  quantityShareBps: z.number().int(),
  revenueMinor: z.union([z.number().int(), z.null()]),
  revenueShareBps: z.union([z.number().int(), z.null()]),
});

export const VendorFulfillmentFunnelSchema = z.object({
  placedCount: z.number().int(),
  confirmedCount: z.number().int(),
  shippedCount: z.number().int(),
  completedCount: z.number().int(),
  uniqueBuyerCount: z.number().int(),
  repeatBuyerCount: z.number().int(),
});

export const VendorRatingBucketSchema = z.object({
  stars: z.number().int().min(1).max(5),
  count: z.number().int(),
  shareBps: z.number().int(),
});

export const VendorReviewHighlightSchema = z.object({
  id: z.string(),
  productId: z.string(),
  productName: z.string(),
  reviewerName: z.string(),
  rating: z.number().int(),
  content: z.string(),
  helpfulCount: z.number().int(),
  hasMedia: z.boolean(),
  vendorReply: z.union([z.string(), z.null()]),
  createdAt: z.string(),
});

export const VendorReviewsSummarySchema = z.object({
  totalReviews: z.number().int(),
  /** Rating * 100 (e.g. 485 = 4.85 stars), avoiding floats on the wire. */
  averageRatingBps: z.number().int(),
  repliedCount: z.number().int(),
  replyRateBps: z.number().int(),
  distribution: z.array(VendorRatingBucketSchema),
  topHelpful: z.array(VendorReviewHighlightSchema),
  needsReply: z.array(VendorReviewHighlightSchema),
});

export const VendorInsightsOverviewSchema = z.object({
  currencyCode: z.string(),
  period: PeriodSchema,
  previousPeriod: PeriodSchema,
  canViewRevenue: z.boolean(),
  revenueComparison: z.union([VendorRevenueComparisonSchema, z.null()]),
  categoryBreakdown: z.array(VendorCategorySliceSchema),
  ocopStarBreakdown: z.array(VendorOcopStarSliceSchema),
  promoChannelBreakdown: z.array(VendorPromoChannelSliceSchema),
  topProducts: z.array(VendorTopProductItemSchema),
  fulfillmentFunnel: VendorFulfillmentFunnelSchema,
  reviewsSummary: VendorReviewsSummarySchema,
});

export class VendorInsightsOverviewResponseDto extends createZodDto(
  z.object({ data: VendorInsightsOverviewSchema }),
) {}

export type VendorInsightsOverview = z.infer<typeof VendorInsightsOverviewSchema>;
export type VendorCategorySlice = z.infer<typeof VendorCategorySliceSchema>;
export type VendorOcopStarSlice = z.infer<typeof VendorOcopStarSliceSchema>;
export type VendorPromoChannelSlice = z.infer<typeof VendorPromoChannelSliceSchema>;
export type VendorTopProductItem = z.infer<typeof VendorTopProductItemSchema>;
export type VendorFulfillmentFunnel = z.infer<typeof VendorFulfillmentFunnelSchema>;
export type VendorReviewsSummary = z.infer<typeof VendorReviewsSummarySchema>;
