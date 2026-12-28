import { Injectable } from '@nestjs/common';
import { and, desc, eq, gte, isNull, lte, lt, ne, notInArray, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  categories,
  orderItems,
  productReviews,
  productVariants,
  products,
  subOrders,
} from '@/core/database/schema/index.js';
import {
  SUB_ORDER_REFUND_PLATFORM_SHARE,
  SUB_ORDER_REFUND_VENDOR_SHARE,
} from '@/modules/payments/index.js';

const VOID_SUB_ORDER_STATUSES = ['PENDING_PAYMENT', 'CANCELLED', 'RETURNED'] as const;

export interface InsightsPeriod {
  from: Date;
  to: Date;
}

export interface VendorPeriodRevenueRow {
  revenueMinor: number;
  netEarningMinor: number;
  subOrderCount: number;
}

export interface RawCategorySliceRow {
  categoryId: string;
  categoryName: string;
  quantitySold: number;
  revenueMinor: number;
}

export interface RawOcopStarSliceRow {
  starRating: number;
  quantitySold: number;
  revenueMinor: number;
}

export interface RawPromoSliceRow {
  channel: 'FLASH_SALE' | 'VENDOR_VOUCHER' | 'REGULAR';
  quantitySold: number;
  revenueMinor: number;
}

export interface RawTopProductRow {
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
  revenueMinor: number;
}

export interface RawFulfillmentFunnelRow {
  placedCount: number;
  confirmedCount: number;
  shippedCount: number;
  completedCount: number;
  uniqueBuyerCount: number;
  repeatBuyerCount: number;
}

export interface RawReviewStatsRow {
  totalReviews: number;
  ratingSum: number;
  repliedCount: number;
  star1: number;
  star2: number;
  star3: number;
  star4: number;
  star5: number;
}

export interface RawReviewHighlightRow {
  id: string;
  productId: string;
  productName: string;
  reviewerName: string;
  rating: number;
  content: string;
  helpfulCount: number;
  mediaCount: number;
  vendorReply: string | null;
  createdAt: Date;
}

function toMinor(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

@Injectable()
export class VendorInsightsRepository {
  async sumRevenueTotals(
    vendorId: string,
    period: InsightsPeriod,
    tx: Tx,
  ): Promise<VendorPeriodRevenueRow> {
    const rows = await tx
      .select({
        revenueMinor: sql<string>`COALESCE(SUM(${subOrders.payableMinor} - ${SUB_ORDER_REFUND_VENDOR_SHARE} - ${SUB_ORDER_REFUND_PLATFORM_SHARE}), 0)`,
        netEarningMinor: sql<string>`COALESCE(SUM(${subOrders.vendorNetEarningMinor} - ${SUB_ORDER_REFUND_VENDOR_SHARE}), 0)`,
        subOrderCount: sql<number>`COUNT(*)::int`,
      })
      .from(subOrders)
      .where(
        and(
          eq(subOrders.vendorId, vendorId),
          notInArray(subOrders.status, [...VOID_SUB_ORDER_STATUSES]),
          ne(subOrders.escrowStatus, 'REFUNDED'),
          gte(subOrders.createdAt, period.from),
          lt(subOrders.createdAt, period.to),
        ),
      );

    const row = rows[0];
    return {
      revenueMinor: toMinor(row?.revenueMinor),
      netEarningMinor: toMinor(row?.netEarningMinor),
      subOrderCount: row?.subOrderCount ?? 0,
    };
  }

  async findCategoryBreakdown(
    vendorId: string,
    period: InsightsPeriod,
    tx: Tx,
  ): Promise<RawCategorySliceRow[]> {
    const rows = await tx
      .select({
        categoryId: sql<string>`COALESCE(${categories.id}::text, 'uncategorized')`,
        categoryName: sql<string>`COALESCE(${categories.name}, 'Chưa phân loại')`,
        quantitySold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
        revenueMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)`,
      })
      .from(orderItems)
      .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .leftJoin(categories, eq(categories.id, products.categoryId))
      .where(
        and(
          eq(orderItems.vendorId, vendorId),
          eq(subOrders.vendorId, vendorId),
          notInArray(subOrders.status, [...VOID_SUB_ORDER_STATUSES]),
          ne(subOrders.escrowStatus, 'REFUNDED'),
          gte(subOrders.createdAt, period.from),
          lt(subOrders.createdAt, period.to),
        ),
      )
      .groupBy(categories.id, categories.name)
      .orderBy(
        desc(sql`SUM(${orderItems.lineTotalMinor})`),
        desc(sql`SUM(${orderItems.quantity})`),
      );

    return rows.map((row) => ({
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      quantitySold: row.quantitySold,
      revenueMinor: toMinor(row.revenueMinor),
    }));
  }

  async findOcopStarBreakdown(
    vendorId: string,
    period: InsightsPeriod,
    tx: Tx,
  ): Promise<RawOcopStarSliceRow[]> {
    const rows = await tx
      .select({
        starRating: sql<number>`COALESCE(${orderItems.ocopStarRatingSnapshot}, 0)::int`,
        quantitySold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
        revenueMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)`,
      })
      .from(orderItems)
      .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
      .where(
        and(
          eq(orderItems.vendorId, vendorId),
          eq(subOrders.vendorId, vendorId),
          notInArray(subOrders.status, [...VOID_SUB_ORDER_STATUSES]),
          ne(subOrders.escrowStatus, 'REFUNDED'),
          gte(subOrders.createdAt, period.from),
          lt(subOrders.createdAt, period.to),
        ),
      )
      .groupBy(sql`COALESCE(${orderItems.ocopStarRatingSnapshot}, 0)`)
      .orderBy(desc(sql`COALESCE(${orderItems.ocopStarRatingSnapshot}, 0)`));

    return rows.map((row) => ({
      starRating: row.starRating,
      quantitySold: row.quantitySold,
      revenueMinor: toMinor(row.revenueMinor),
    }));
  }

  async findPromoChannelBreakdown(
    vendorId: string,
    period: InsightsPeriod,
    tx: Tx,
  ): Promise<RawPromoSliceRow[]> {
    const channelExpr = sql<'FLASH_SALE' | 'VENDOR_VOUCHER' | 'REGULAR'>`
      CASE
        WHEN ${orderItems.isFlashSaleApplied} = true THEN 'FLASH_SALE'
        WHEN ${subOrders.vendorVoucherId} IS NOT NULL OR ${subOrders.vendorDiscountMinor} > 0 THEN 'VENDOR_VOUCHER'
        ELSE 'REGULAR'
      END
    `;

    const rows = await tx
      .select({
        channel: channelExpr,
        quantitySold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
        revenueMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)`,
      })
      .from(orderItems)
      .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
      .where(
        and(
          eq(orderItems.vendorId, vendorId),
          eq(subOrders.vendorId, vendorId),
          notInArray(subOrders.status, [...VOID_SUB_ORDER_STATUSES]),
          ne(subOrders.escrowStatus, 'REFUNDED'),
          gte(subOrders.createdAt, period.from),
          lt(subOrders.createdAt, period.to),
        ),
      )
      .groupBy(channelExpr)
      .orderBy(desc(sql`SUM(${orderItems.lineTotalMinor})`));

    return rows.map((row) => ({
      channel: row.channel,
      quantitySold: row.quantitySold,
      revenueMinor: toMinor(row.revenueMinor),
    }));
  }

  async findTopProducts(
    vendorId: string,
    period: InsightsPeriod,
    limit: number,
    tx: Tx,
  ): Promise<RawTopProductRow[]> {
    const rows = await tx
      .select({
        productId: orderItems.productId,
        variantId: orderItems.variantId,
        productName: sql<string>`MAX(${orderItems.productNameSnapshot})`,
        variantName: sql<string>`MAX(${orderItems.variantNameSnapshot})`,
        sku: sql<string>`MAX(${orderItems.skuSnapshot})`,
        thumbnailUrl: sql<string | null>`MAX(${orderItems.thumbnailUrlSnapshot})`,
        ocopStarRating: sql<number | null>`MAX(${orderItems.ocopStarRatingSnapshot})`,
        quantitySold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
        orderCount: sql<number>`COUNT(DISTINCT ${orderItems.subOrderId})::int`,
        stockQuantity: sql<number>`COALESCE(MAX(${productVariants.stockQuantity}), 0)::int`,
        revenueMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)`,
      })
      .from(orderItems)
      .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
      .leftJoin(productVariants, eq(productVariants.id, orderItems.variantId))
      .where(
        and(
          eq(orderItems.vendorId, vendorId),
          eq(subOrders.vendorId, vendorId),
          notInArray(subOrders.status, [...VOID_SUB_ORDER_STATUSES]),
          ne(subOrders.escrowStatus, 'REFUNDED'),
          gte(subOrders.createdAt, period.from),
          lt(subOrders.createdAt, period.to),
        ),
      )
      .groupBy(orderItems.productId, orderItems.variantId)
      .orderBy(desc(sql`SUM(${orderItems.lineTotalMinor})`), desc(sql`SUM(${orderItems.quantity})`))
      .limit(limit);

    return rows.map((row) => ({
      productId: row.productId,
      variantId: row.variantId,
      productName: row.productName,
      variantName: row.variantName,
      sku: row.sku,
      thumbnailUrl: row.thumbnailUrl,
      ocopStarRating: row.ocopStarRating,
      quantitySold: row.quantitySold,
      orderCount: row.orderCount,
      stockQuantity: row.stockQuantity,
      revenueMinor: toMinor(row.revenueMinor),
    }));
  }

  async findFulfillmentFunnel(
    vendorId: string,
    period: InsightsPeriod,
    tx: Tx,
  ): Promise<RawFulfillmentFunnelRow> {
    const orderRows = await tx
      .select({
        placedCount: sql<number>`COUNT(*)::int`,
        confirmedCount: sql<number>`(COUNT(*) FILTER (WHERE ${subOrders.confirmedAt} IS NOT NULL OR ${subOrders.status} IN ('CONFIRMED', 'PACKING', 'SHIPPING', 'DELIVERED', 'COMPLETED')))::int`,
        shippedCount: sql<number>`(COUNT(*) FILTER (WHERE ${subOrders.shippedAt} IS NOT NULL OR ${subOrders.status} IN ('SHIPPING', 'DELIVERED', 'COMPLETED')))::int`,
        completedCount: sql<number>`(COUNT(*) FILTER (WHERE ${subOrders.status} IN ('DELIVERED', 'COMPLETED') AND ${subOrders.escrowStatus} <> 'REFUNDED'))::int`,
        uniqueBuyerCount: sql<number>`COUNT(DISTINCT ${subOrders.buyerId})::int`,
      })
      .from(subOrders)
      .where(
        and(
          eq(subOrders.vendorId, vendorId),
          ne(subOrders.status, 'PENDING_PAYMENT'),
          gte(subOrders.createdAt, period.from),
          lt(subOrders.createdAt, period.to),
        ),
      );

    const repeatRows = await tx
      .select({
        repeatBuyers: sql<number>`COUNT(*)::int`,
      })
      .from(
        tx
          .select({ buyerId: subOrders.buyerId })
          .from(subOrders)
          .where(
            and(
              eq(subOrders.vendorId, vendorId),
              notInArray(subOrders.status, [...VOID_SUB_ORDER_STATUSES]),
              gte(subOrders.createdAt, period.from),
              lt(subOrders.createdAt, period.to),
            ),
          )
          .groupBy(subOrders.buyerId)
          .having(sql`COUNT(*) >= 2`)
          .as('repeat_buyers'),
      );

    const row = orderRows[0];
    return {
      placedCount: row?.placedCount ?? 0,
      confirmedCount: row?.confirmedCount ?? 0,
      shippedCount: row?.shippedCount ?? 0,
      completedCount: row?.completedCount ?? 0,
      uniqueBuyerCount: row?.uniqueBuyerCount ?? 0,
      repeatBuyerCount: repeatRows[0]?.repeatBuyers ?? 0,
    };
  }

  async findReviewStats(vendorId: string, tx: Tx): Promise<RawReviewStatsRow> {
    const rows = await tx
      .select({
        totalReviews: sql<number>`COUNT(*)::int`,
        ratingSum: sql<number>`COALESCE(SUM(${productReviews.rating}), 0)::int`,
        repliedCount: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.vendorReply} IS NOT NULL))::int`,
        star1: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.rating} = 1))::int`,
        star2: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.rating} = 2))::int`,
        star3: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.rating} = 3))::int`,
        star4: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.rating} = 4))::int`,
        star5: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.rating} = 5))::int`,
      })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .where(
        and(
          eq(products.vendorId, vendorId),
          eq(productReviews.status, 'APPROVED'),
          isNull(productReviews.deletedAt),
        ),
      );

    const row = rows[0];
    return {
      totalReviews: row?.totalReviews ?? 0,
      ratingSum: row?.ratingSum ?? 0,
      repliedCount: row?.repliedCount ?? 0,
      star1: row?.star1 ?? 0,
      star2: row?.star2 ?? 0,
      star3: row?.star3 ?? 0,
      star4: row?.star4 ?? 0,
      star5: row?.star5 ?? 0,
    };
  }

  async findTopHelpfulReviews(
    vendorId: string,
    limit: number,
    tx: Tx,
  ): Promise<RawReviewHighlightRow[]> {
    return tx
      .select({
        id: productReviews.id,
        productId: products.id,
        productName: products.name,
        reviewerName: productReviews.reviewerName,
        rating: productReviews.rating,
        content: productReviews.content,
        helpfulCount: productReviews.helpfulCount,
        mediaCount: sql<number>`jsonb_array_length(${productReviews.media})::int`,
        vendorReply: productReviews.vendorReply,
        createdAt: productReviews.createdAt,
      })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .where(
        and(
          eq(products.vendorId, vendorId),
          eq(productReviews.status, 'APPROVED'),
          isNull(productReviews.deletedAt),
          gte(productReviews.rating, 4),
        ),
      )
      .orderBy(
        desc(productReviews.helpfulCount),
        desc(productReviews.rating),
        desc(productReviews.createdAt),
      )
      .limit(limit);
  }

  async findUnrepliedLowReviews(
    vendorId: string,
    limit: number,
    tx: Tx,
  ): Promise<RawReviewHighlightRow[]> {
    return tx
      .select({
        id: productReviews.id,
        productId: products.id,
        productName: products.name,
        reviewerName: productReviews.reviewerName,
        rating: productReviews.rating,
        content: productReviews.content,
        helpfulCount: productReviews.helpfulCount,
        mediaCount: sql<number>`jsonb_array_length(${productReviews.media})::int`,
        vendorReply: productReviews.vendorReply,
        createdAt: productReviews.createdAt,
      })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .where(
        and(
          eq(products.vendorId, vendorId),
          eq(productReviews.status, 'APPROVED'),
          isNull(productReviews.deletedAt),
          isNull(productReviews.vendorReply),
          lte(productReviews.rating, 3),
        ),
      )
      .orderBy(productReviews.rating, desc(productReviews.createdAt))
      .limit(limit);
  }
}
