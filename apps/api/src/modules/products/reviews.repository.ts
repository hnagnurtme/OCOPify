import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import { productReviews, type ProductReview } from '@/core/database/schema/product-reviews.js';
import { productVariants } from '@/core/database/schema/product-variants.js';

import type { QueryProductReviewsDto } from './dto/query-product-reviews.dto.js';

export interface ReviewWithVariantRow {
  review: ProductReview;
  variantName: string | null;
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
}
