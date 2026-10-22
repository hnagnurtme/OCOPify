import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import { productReviews, type ProductReview } from '@/core/database/schema/product-reviews.js';
import { productVariants } from '@/core/database/schema/product-variants.js';
import { products } from '@/core/database/schema/products.js';

import type { QueryProductReviewsDto } from './dto/query-product-reviews.dto.js';
import type { QueryVendorReviewsDto } from './dto/query-vendor-reviews.dto.js';

export interface ReviewWithVariantRow {
  review: ProductReview;
  variantName: string | null;
}

export interface VendorReviewRow {
  review: ProductReview;
  variantName: string | null;
  productName: string;
  productSlug: string;
}

export interface RatingSummaryResult {
  averageRating: number;
  totalReviews: number;
  breakdown: {
    5: number;
    4: number;
    3: number;
    2: number;
    1: number;
  };
  mediaCount: number;
}

@Injectable()
export class ReviewsRepository {
  async findReviewsByProductId(
    productId: string,
    dto: QueryProductReviewsDto,
    tx: Tx,
  ): Promise<{ items: ReviewWithVariantRow[]; total: number }> {
    const conditions = [
      eq(productReviews.productId, productId),
      eq(productReviews.status, 'APPROVED'),
      isNull(productReviews.deletedAt),
    ];
    if (dto.rating) {
      conditions.push(eq(productReviews.rating, dto.rating));
    }
    if (dto.hasMedia) {
      conditions.push(sql`jsonb_array_length(${productReviews.media}) > 0`);
    }
    const whereClause = and(...conditions);
    const [totalRes] = await tx.select({ val: count() }).from(productReviews).where(whereClause);
    const total = totalRes?.val ?? 0;
    const offset = (dto.page - 1) * dto.limit;
    const rows = await tx
      .select({
        review: productReviews,
        variantName: productVariants.name,
      })
      .from(productReviews)
      .leftJoin(productVariants, eq(productReviews.variantId, productVariants.id))
      .where(whereClause)
      .orderBy(desc(productReviews.createdAt))
      .limit(dto.limit)
      .offset(offset);
    return { items: rows, total };
  }

  async getRatingSummary(productId: string, tx: Tx): Promise<RatingSummaryResult> {
    const baseWhere = and(
      eq(productReviews.productId, productId),
      eq(productReviews.status, 'APPROVED'),
      isNull(productReviews.deletedAt),
    );
    const rows = await tx
      .select({
        rating: productReviews.rating,
        count: count(),
      })
      .from(productReviews)
      .where(baseWhere)
      .groupBy(productReviews.rating);
    const breakdown: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let totalReviews = 0;
    let sumScore = 0;
    for (const r of rows) {
      breakdown[r.rating] = r.count;
      totalReviews += r.count;
      sumScore += r.rating * r.count;
    }
    const [mediaCountRes] = await tx
      .select({ val: count() })
      .from(productReviews)
      .where(and(baseWhere, sql`jsonb_array_length(${productReviews.media}) > 0`));
    const averageRating = totalReviews > 0 ? Number((sumScore / totalReviews).toFixed(1)) : 5.0;
    return {
      averageRating,
      totalReviews,
      breakdown: {
        5: breakdown[5] ?? 0,
        4: breakdown[4] ?? 0,
        3: breakdown[3] ?? 0,
        2: breakdown[2] ?? 0,
        1: breakdown[1] ?? 0,
      },
      mediaCount: mediaCountRes?.val ?? 0,
    };
  }

  /* ── Vendor surface ──────────────────────────────────────────────────── */

  /**
   * Every review of the shop's own products.
   *
   * Scoped through `products.vendor_id` because `products_reviews` carries no
   * `vendor_id` of its own — the same derivation the `vendor` branch of
   * `products_reviews_access_policy` uses, so the WHERE clause and the policy
   * agree instead of one quietly widening the other.
   */
  async findReviewsForVendor(
    vendorId: string,
    dto: QueryVendorReviewsDto,
    tx: Tx,
  ): Promise<{ items: VendorReviewRow[]; total: number }> {
    const conditions: SQL[] = [
      eq(products.vendorId, vendorId),
      eq(productReviews.status, 'APPROVED'),
      isNull(productReviews.deletedAt),
    ];
    if (dto.rating !== undefined) conditions.push(eq(productReviews.rating, dto.rating));
    if (dto.productId !== undefined) conditions.push(eq(productReviews.productId, dto.productId));
    if (dto.hasReply === true) conditions.push(isNotNull(productReviews.vendorReply));
    if (dto.hasReply === false) conditions.push(isNull(productReviews.vendorReply));

    const whereClause = and(...conditions);

    const [totalRes] = await tx
      .select({ val: count() })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .where(whereClause);

    const rows = await tx
      .select({
        review: productReviews,
        variantName: productVariants.name,
        productName: products.name,
        productSlug: products.slug,
      })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .leftJoin(productVariants, eq(productReviews.variantId, productVariants.id))
      .where(whereClause)
      .orderBy(desc(productReviews.createdAt), desc(productReviews.id))
      .limit(dto.limit)
      .offset((dto.page - 1) * dto.limit);

    return { items: rows, total: totalRes?.val ?? 0 };
  }

  /** How many of the shop's reviews are still waiting for an answer. */
  async countAwaitingReply(vendorId: string, tx: Tx): Promise<number> {
    const [row] = await tx
      .select({ val: count() })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .where(
        and(
          eq(products.vendorId, vendorId),
          eq(productReviews.status, 'APPROVED'),
          isNull(productReviews.deletedAt),
          isNull(productReviews.vendorReply),
        ),
      );

    return row?.val ?? 0;
  }

  async findForVendorById(id: string, vendorId: string, tx: Tx): Promise<VendorReviewRow | null> {
    const [row] = await tx
      .select({
        review: productReviews,
        variantName: productVariants.name,
        productName: products.name,
        productSlug: products.slug,
      })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .leftJoin(productVariants, eq(productReviews.variantId, productVariants.id))
      .where(
        and(
          eq(productReviews.id, id),
          eq(products.vendorId, vendorId),
          isNull(productReviews.deletedAt),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  /**
   * Writes exactly three columns, never a spread object.
   *
   * RLS cannot say "only these columns", and
   * `trg_product_reviews_vendor_reply_guard` is the last net rather than the
   * only one: a `set({ ...dto })` here would hand a client the rating and the
   * customer's own words (plan/06 §4.2 constraint 1).
   */
  async setVendorReply(id: string, reply: string | null, tx: Tx): Promise<ProductReview | null> {
    const now = new Date();
    const [updated] = await tx
      .update(productReviews)
      .set({
        vendorReply: reply,
        // Server clock, never a timestamp from the request.
        vendorReplyAt: reply === null ? null : now,
        updatedAt: now,
      })
      .where(
        and(
          eq(productReviews.id, id),
          eq(productReviews.status, 'APPROVED'),
          isNull(productReviews.deletedAt),
        ),
      )
      .returning();

    return updated ?? null;
  }
}
