import { Injectable } from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNull, lte, lt, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  categories,
  disputes,
  orderItems,
  orders,
  productInteractions,
  productReviews,
  products,
  provinces,
  regions,
  subOrders,
  vendors,
  type CheckoutPaymentMethodCode,
  type DisputeReasonCode,
} from '@/core/database/schema/index.js';
import type { SubOrderCancelInitiator } from '@/core/database/schema/sub-orders.js';

import type { Period } from './admin-insights.repository.js';

const PAID_SCOPE: SQL = sql`(
  ${orders.paidAt} IS NOT NULL
  OR (${orders.selectedPaymentMethod} = 'COD' AND ${subOrders.status} <> 'PENDING_PAYMENT')
)`;

const PAID_AT: SQL = sql`COALESCE(${orders.paidAt}, ${subOrders.createdAt})`;

const REVENUE_BEARING: SQL = sql`${subOrders.status} NOT IN ('CANCELLED', 'RETURNED') AND ${subOrders.escrowStatus} <> 'REFUNDED'`;

const DELIVERED_SUCCESSFULLY: SQL = sql`${subOrders.status} IN ('DELIVERED', 'COMPLETED') AND ${subOrders.escrowStatus} <> 'REFUNDED'`;

function paidInPeriod(period: Period): SQL | undefined {
  return and(
    PAID_SCOPE,
    sql`${PAID_AT} >= ${period.from.toISOString()}::timestamptz`,
    sql`${PAID_AT} < ${period.to.toISOString()}::timestamptz`,
  );
}

function toMinor(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

export interface PlatformPeriodFinancialRow {
  gmvMinor: number;
  commissionMinor: number;
  revenueOrderCount: number;
}

export interface PlatformEscrowRow {
  holdingMinor: number;
  frozenMinor: number;
}

export interface PlatformCategoryRow {
  categoryId: string;
  categoryName: string;
  gmvMinor: number;
  quantitySold: number;
  orderCount: number;
}

export interface PlatformOcopStarRow {
  starRating: number;
  gmvMinor: number;
  quantitySold: number;
}

export interface PlatformRegionalRow {
  provinceId: string;
  provinceCode: string;
  provinceName: string;
  regionName: string;
  gmvMinor: number;
  vendorCount: number;
  quantitySold: number;
}

export interface PlatformPaymentMixRow {
  method: CheckoutPaymentMethodCode;
  subOrderCount: number;
  gmvMinor: number;
  cancelledCount: number;
}

export interface PlatformConversionFunnelRow {
  productViews: number;
  productClicks: number;
  paidSubOrders: number;
  completedSubOrders: number;
}

export interface PlatformTopProductRow {
  productId: string;
  productName: string;
  vendorId: string;
  vendorName: string;
  provinceName: string;
  ocopStarRating: number | null;
  quantitySold: number;
  gmvMinor: number;
}

export interface PlatformTopVendorRow {
  vendorId: string;
  vendorName: string;
  provinceName: string;
  completedOrderCount: number;
  gmvMinor: number;
  commissionMinor: number;
}

export interface PlatformReviewPulseRaw {
  totalReviews: number;
  ratingSum: number;
  mediaReviews: number;
  star1: number;
  star2: number;
  star3: number;
  star4: number;
  star5: number;
}

export interface PlatformProductRatingAlertRow {
  productId: string;
  productName: string;
  vendorName: string;
  reviewCount: number;
  averageRatingBps: number;
}

export interface PlatformCancelReasonRow {
  initiator: SubOrderCancelInitiator | 'UNKNOWN';
  count: number;
}

export interface PlatformDisputeReasonRow {
  reasonCode: DisputeReasonCode;
  count: number;
  claimedAmountMinor: number;
}

@Injectable()
export class AdminDashboardAnalyticsRepository {
  async findPeriodFinancials(period: Period, tx: Tx): Promise<PlatformPeriodFinancialRow> {
    const rows = await tx
      .select({
        gmvMinor: sql<string>`COALESCE(SUM(${subOrders.payableMinor}) FILTER (WHERE ${REVENUE_BEARING}), 0)`,
        commissionMinor: sql<string>`COALESCE(SUM(${subOrders.commissionAmountMinor}) FILTER (WHERE ${REVENUE_BEARING}), 0)`,
        revenueOrderCount: sql<number>`(COUNT(*) FILTER (WHERE ${REVENUE_BEARING}))::int`,
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(paidInPeriod(period));

    const row = rows[0];
    return {
      gmvMinor: toMinor(row?.gmvMinor),
      commissionMinor: toMinor(row?.commissionMinor),
      revenueOrderCount: row?.revenueOrderCount ?? 0,
    };
  }

  async findEscrowLiability(tx: Tx): Promise<PlatformEscrowRow> {
    const rows = await tx
      .select({
        holdingMinor: sql<string>`COALESCE(SUM(${subOrders.vendorNetEarningMinor}) FILTER (WHERE ${subOrders.escrowStatus} = 'HOLDING'), 0)`,
        frozenMinor: sql<string>`COALESCE(SUM(${subOrders.vendorNetEarningMinor}) FILTER (WHERE ${subOrders.escrowStatus} = 'FROZEN'), 0)`,
      })
      .from(subOrders)
      .where(inArray(subOrders.escrowStatus, ['HOLDING', 'FROZEN']));

    const row = rows[0];
    return {
      holdingMinor: toMinor(row?.holdingMinor),
      frozenMinor: toMinor(row?.frozenMinor),
    };
  }

  async findCategoryBreakdown(period: Period, tx: Tx): Promise<PlatformCategoryRow[]> {
    const rows = await tx
      .select({
        categoryId: sql<string>`COALESCE(${categories.id}::text, 'uncategorized')`,
        categoryName: sql<string>`COALESCE(${categories.name}, 'Chưa phân loại')`,
        gmvMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)`,
        quantitySold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
        orderCount: sql<number>`COUNT(DISTINCT ${orderItems.subOrderId})::int`,
      })
      .from(orderItems)
      .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .leftJoin(categories, eq(categories.id, products.categoryId))
      .where(and(paidInPeriod(period), REVENUE_BEARING))
      .groupBy(categories.id, categories.name)
      .orderBy(desc(sql`SUM(${orderItems.lineTotalMinor})`));

    return rows.map((row) => ({
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      gmvMinor: toMinor(row.gmvMinor),
      quantitySold: row.quantitySold,
      orderCount: row.orderCount,
    }));
  }

  async findOcopStarBreakdown(period: Period, tx: Tx): Promise<PlatformOcopStarRow[]> {
    const rows = await tx
      .select({
        starRating: sql<number>`COALESCE(${orderItems.ocopStarRatingSnapshot}, 0)::int`,
        gmvMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)`,
        quantitySold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
      })
      .from(orderItems)
      .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(and(paidInPeriod(period), REVENUE_BEARING))
      .groupBy(sql`COALESCE(${orderItems.ocopStarRatingSnapshot}, 0)`)
      .orderBy(desc(sql`COALESCE(${orderItems.ocopStarRatingSnapshot}, 0)`));

    return rows.map((row) => ({
      starRating: row.starRating,
      gmvMinor: toMinor(row.gmvMinor),
      quantitySold: row.quantitySold,
    }));
  }

  async findRegionalBreakdown(
    period: Period,
    limit: number,
    tx: Tx,
  ): Promise<PlatformRegionalRow[]> {
    const rows = await tx
      .select({
        provinceId: provinces.id,
        provinceCode: provinces.code,
        provinceName: provinces.name,
        regionName: regions.name,
        gmvMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)`,
        vendorCount: sql<number>`COUNT(DISTINCT ${orderItems.vendorId})::int`,
        quantitySold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
      })
      .from(orderItems)
      .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .innerJoin(provinces, eq(provinces.id, products.originProvinceId))
      .innerJoin(regions, eq(regions.id, provinces.regionId))
      .where(and(paidInPeriod(period), REVENUE_BEARING))
      .groupBy(provinces.id, provinces.code, provinces.name, regions.name)
      .orderBy(desc(sql`SUM(${orderItems.lineTotalMinor})`))
      .limit(limit);

    return rows.map((row) => ({
      provinceId: row.provinceId,
      provinceCode: row.provinceCode,
      provinceName: row.provinceName,
      regionName: row.regionName,
      gmvMinor: toMinor(row.gmvMinor),
      vendorCount: row.vendorCount,
      quantitySold: row.quantitySold,
    }));
  }

  async findPaymentMix(period: Period, tx: Tx): Promise<PlatformPaymentMixRow[]> {
    const rows = await tx
      .select({
        method: orders.selectedPaymentMethod,
        subOrderCount: sql<number>`COUNT(*)::int`,
        gmvMinor: sql<string>`COALESCE(SUM(${subOrders.payableMinor}) FILTER (WHERE ${REVENUE_BEARING}), 0)`,
        cancelledCount: sql<number>`(COUNT(*) FILTER (WHERE ${subOrders.status} = 'CANCELLED'))::int`,
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(paidInPeriod(period))
      .groupBy(orders.selectedPaymentMethod)
      .orderBy(desc(sql`COUNT(*)`));

    return rows.map((row) => ({
      method: row.method,
      subOrderCount: row.subOrderCount,
      gmvMinor: toMinor(row.gmvMinor),
      cancelledCount: row.cancelledCount,
    }));
  }

  async findConversionFunnel(period: Period, tx: Tx): Promise<PlatformConversionFunnelRow> {
    const [interactionRows, orderRows] = await Promise.all([
      tx
        .select({
          views: sql<number>`(COUNT(*) FILTER (WHERE ${productInteractions.eventType} = 'PRODUCT_VIEW'))::int`,
          clicks: sql<number>`(COUNT(*) FILTER (WHERE ${productInteractions.eventType} = 'PRODUCT_CLICK'))::int`,
        })
        .from(productInteractions)
        .where(
          and(
            gte(productInteractions.occurredAt, period.from),
            lt(productInteractions.occurredAt, period.to),
          ),
        ),
      tx
        .select({
          paidSubOrders: sql<number>`COUNT(*)::int`,
          completedSubOrders: sql<number>`(COUNT(*) FILTER (WHERE ${DELIVERED_SUCCESSFULLY}))::int`,
        })
        .from(subOrders)
        .innerJoin(orders, eq(orders.id, subOrders.orderId))
        .where(paidInPeriod(period)),
    ]);

    return {
      productViews: interactionRows[0]?.views ?? 0,
      productClicks: interactionRows[0]?.clicks ?? 0,
      paidSubOrders: orderRows[0]?.paidSubOrders ?? 0,
      completedSubOrders: orderRows[0]?.completedSubOrders ?? 0,
    };
  }

  async findTopProducts(period: Period, limit: number, tx: Tx): Promise<PlatformTopProductRow[]> {
    const vendorNameExpr = sql<string>`COALESCE(${vendors.displayName}, ${vendors.name})`;
    const rows = await tx
      .select({
        productId: orderItems.productId,
        productName: sql<string>`MAX(${orderItems.productNameSnapshot})`,
        vendorId: vendors.id,
        vendorName: vendorNameExpr,
        provinceName: provinces.name,
        ocopStarRating: sql<number | null>`MAX(${orderItems.ocopStarRatingSnapshot})`,
        quantitySold: sql<number>`COALESCE(SUM(${orderItems.quantity}), 0)::int`,
        gmvMinor: sql<string>`COALESCE(SUM(${orderItems.lineTotalMinor}), 0)`,
      })
      .from(orderItems)
      .innerJoin(subOrders, eq(subOrders.id, orderItems.subOrderId))
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(products, eq(products.id, orderItems.productId))
      .innerJoin(vendors, eq(vendors.id, orderItems.vendorId))
      .innerJoin(provinces, eq(provinces.id, products.originProvinceId))
      .where(and(paidInPeriod(period), REVENUE_BEARING))
      .groupBy(orderItems.productId, vendors.id, vendors.displayName, vendors.name, provinces.name)
      .orderBy(desc(sql`SUM(${orderItems.lineTotalMinor})`), desc(sql`SUM(${orderItems.quantity})`))
      .limit(limit);

    return rows.map((row) => ({
      productId: row.productId,
      productName: row.productName,
      vendorId: row.vendorId,
      vendorName: row.vendorName,
      provinceName: row.provinceName,
      ocopStarRating: row.ocopStarRating,
      quantitySold: row.quantitySold,
      gmvMinor: toMinor(row.gmvMinor),
    }));
  }

  async findTopVendors(period: Period, limit: number, tx: Tx): Promise<PlatformTopVendorRow[]> {
    const vendorNameExpr = sql<string>`COALESCE(${vendors.displayName}, ${vendors.name})`;
    const rows = await tx
      .select({
        vendorId: vendors.id,
        vendorName: vendorNameExpr,
        provinceName: sql<string>`COALESCE(${provinces.name}, 'Toàn quốc')`,
        completedOrderCount: sql<number>`(COUNT(*) FILTER (WHERE ${DELIVERED_SUCCESSFULLY}))::int`,
        gmvMinor: sql<string>`COALESCE(SUM(${subOrders.payableMinor}), 0)`,
        commissionMinor: sql<string>`COALESCE(SUM(${subOrders.commissionAmountMinor}), 0)`,
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .innerJoin(vendors, eq(vendors.id, subOrders.vendorId))
      .leftJoin(provinces, eq(provinces.id, vendors.provinceId))
      .where(and(paidInPeriod(period), REVENUE_BEARING))
      .groupBy(vendors.id, vendors.displayName, vendors.name, provinces.name)
      .orderBy(desc(sql`SUM(${subOrders.payableMinor})`))
      .limit(limit);

    return rows.map((row) => ({
      vendorId: row.vendorId,
      vendorName: row.vendorName,
      provinceName: row.provinceName,
      completedOrderCount: row.completedOrderCount,
      gmvMinor: toMinor(row.gmvMinor),
      commissionMinor: toMinor(row.commissionMinor),
    }));
  }

  async findReviewPulse(tx: Tx): Promise<PlatformReviewPulseRaw> {
    const rows = await tx
      .select({
        totalReviews: sql<number>`COUNT(*)::int`,
        ratingSum: sql<number>`COALESCE(SUM(${productReviews.rating}), 0)::int`,
        mediaReviews: sql<number>`(COUNT(*) FILTER (WHERE jsonb_array_length(${productReviews.media}) > 0))::int`,
        star1: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.rating} = 1))::int`,
        star2: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.rating} = 2))::int`,
        star3: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.rating} = 3))::int`,
        star4: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.rating} = 4))::int`,
        star5: sql<number>`(COUNT(*) FILTER (WHERE ${productReviews.rating} = 5))::int`,
      })
      .from(productReviews)
      .where(and(eq(productReviews.status, 'APPROVED'), isNull(productReviews.deletedAt)));

    const row = rows[0];
    return {
      totalReviews: row?.totalReviews ?? 0,
      ratingSum: row?.ratingSum ?? 0,
      mediaReviews: row?.mediaReviews ?? 0,
      star1: row?.star1 ?? 0,
      star2: row?.star2 ?? 0,
      star3: row?.star3 ?? 0,
      star4: row?.star4 ?? 0,
      star5: row?.star5 ?? 0,
    };
  }

  async findTopBayesianRatedProducts(
    limit: number,
    tx: Tx,
  ): Promise<PlatformProductRatingAlertRow[]> {
    const vendorNameExpr = sql<string>`COALESCE(${vendors.displayName}, ${vendors.name})`;
    // Bayesian prior: m = 3 reviews at C = 4.2 stars.
    const bayesianExpr = sql<number>`((COUNT(*)::float / (COUNT(*) + 3)) * AVG(${productReviews.rating}) + (3.0 / (COUNT(*) + 3)) * 4.2)`;

    const rows = await tx
      .select({
        productId: products.id,
        productName: products.name,
        vendorName: vendorNameExpr,
        reviewCount: sql<number>`COUNT(*)::int`,
        avgBps: sql<number>`ROUND(AVG(${productReviews.rating}) * 100)::int`,
      })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .innerJoin(vendors, eq(vendors.id, products.vendorId))
      .where(and(eq(productReviews.status, 'APPROVED'), isNull(productReviews.deletedAt)))
      .groupBy(products.id, products.name, vendors.displayName, vendors.name)
      .orderBy(desc(bayesianExpr), desc(sql`COUNT(*)`))
      .limit(limit);

    return rows.map((row) => ({
      productId: row.productId,
      productName: row.productName,
      vendorName: row.vendorName,
      reviewCount: row.reviewCount,
      averageRatingBps: row.avgBps,
    }));
  }

  async findLowRatedProductAlerts(
    period: Period,
    limit: number,
    tx: Tx,
  ): Promise<PlatformProductRatingAlertRow[]> {
    const vendorNameExpr = sql<string>`COALESCE(${vendors.displayName}, ${vendors.name})`;
    const rows = await tx
      .select({
        productId: products.id,
        productName: products.name,
        vendorName: vendorNameExpr,
        reviewCount: sql<number>`COUNT(*)::int`,
        avgBps: sql<number>`ROUND(AVG(${productReviews.rating}) * 100)::int`,
      })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .innerJoin(vendors, eq(vendors.id, products.vendorId))
      .where(
        and(
          eq(productReviews.status, 'APPROVED'),
          isNull(productReviews.deletedAt),
          lte(productReviews.rating, 2),
          gte(productReviews.createdAt, period.from),
          lt(productReviews.createdAt, period.to),
        ),
      )
      .groupBy(products.id, products.name, vendors.displayName, vendors.name)
      .orderBy(desc(sql`COUNT(*)`), sql`AVG(${productReviews.rating})`)
      .limit(limit);

    return rows.map((row) => ({
      productId: row.productId,
      productName: row.productName,
      vendorName: row.vendorName,
      reviewCount: row.reviewCount,
      averageRatingBps: row.avgBps,
    }));
  }

  async findCancelInitiatorBreakdown(period: Period, tx: Tx): Promise<PlatformCancelReasonRow[]> {
    const initiatorExpr = sql<
      SubOrderCancelInitiator | 'UNKNOWN'
    >`COALESCE(${subOrders.cancelInitiator}, 'UNKNOWN')`;
    return tx
      .select({
        initiator: initiatorExpr,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(and(paidInPeriod(period), eq(subOrders.status, 'CANCELLED')))
      .groupBy(initiatorExpr)
      .orderBy(desc(sql`COUNT(*)`));
  }

  async findDisputeReasonBreakdown(period: Period, tx: Tx): Promise<PlatformDisputeReasonRow[]> {
    const rows = await tx
      .select({
        reasonCode: disputes.reasonCode,
        count: sql<number>`COUNT(*)::int`,
        claimedAmountMinor: sql<string>`COALESCE(SUM(${disputes.claimedAmountMinor}), 0)`,
      })
      .from(disputes)
      .where(and(gte(disputes.createdAt, period.from), lt(disputes.createdAt, period.to)))
      .groupBy(disputes.reasonCode)
      .orderBy(desc(sql`COUNT(*)`));

    return rows.map((row) => ({
      reasonCode: row.reasonCode,
      count: row.count,
      claimedAmountMinor: toMinor(row.claimedAmountMinor),
    }));
  }
}
