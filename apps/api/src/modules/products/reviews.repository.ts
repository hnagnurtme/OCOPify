import { Injectable } from '@nestjs/common';
import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import type { Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import {
  productReviews,
  type ProductReview,
  type ProductReviewStatus,
} from '@/core/database/schema/product-reviews.js';
import { productVariants } from '@/core/database/schema/product-variants.js';
import { products } from '@/core/database/schema/products.js';
import { users } from '@/core/database/schema/users.js';
import { vendors } from '@/core/database/schema/vendors.js';

import type { QueryAdminReviewsDto } from './dto/query-admin-reviews.dto.js';
import type { QueryProductReviewsDto } from './dto/query-product-reviews.dto.js';
import type { QueryVendorReviewsDto } from './dto/query-vendor-reviews.dto.js';

/** One review as the platform admin sees it: any shop, either status. */
export interface AdminReviewRow {
  review: ProductReview;
  variantName: string | null;
  productName: string;
  productSlug: string;
  vendorId: string;
  vendorName: string;
  vendorSlug: string;
  moderatedByName: string | null;
}

export interface AdminReviewStatsRow {
  totalCount: number;
  hiddenCount: number;
  hiddenLast7DaysCount: number;
  newLast7DaysCount: number;
  newWithMediaLast7DaysCount: number;
  lowRatingLast7DaysCount: number;
  averageRating: number | null;
}

const moderators = alias(users, 'moderators');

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

  /** Current account photos by user id. `users` is closed to `public` mode, so this needs `admin`. */
  async findAvatarUrls(userIds: readonly string[], tx: Tx): Promise<Map<string, string>> {
    const rows = await tx
      .select({ id: users.id, avatarUrl: users.avatarUrl })
      .from(users)
      .where(
        and(inArray(users.id, [...userIds]), isNotNull(users.avatarUrl), isNull(users.deletedAt)),
      );
    return new Map(rows.flatMap((row) => (row.avatarUrl ? [[row.id, row.avatarUrl]] : [])));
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

  /* ── Platform admin surface (plan/09 §3.6, Q38) ─────────────────────── */

  private adminSelection() {
    return {
      review: productReviews,
      variantName: productVariants.name,
      productName: products.name,
      productSlug: products.slug,
      vendorId: vendors.id,
      vendorName: vendors.name,
      vendorSlug: vendors.slug,
      moderatedByName: moderators.fullName,
    };
  }

  /**
   * Every review of every shop, newest first. Runs in `admin` mode, so RLS
   * lets every row through and the WHERE clause is the only filter; deleted
   * rows stay out because nothing on this screen can act on them.
   */
  async findReviewsForAdmin(
    dto: QueryAdminReviewsDto,
    tx: Tx,
  ): Promise<{ items: AdminReviewRow[]; total: number }> {
    const conditions: SQL[] = [isNull(productReviews.deletedAt)];
    if (dto.status !== undefined) conditions.push(eq(productReviews.status, dto.status));
    if (dto.rating !== undefined) conditions.push(eq(productReviews.rating, dto.rating));
    if (dto.vendorId !== undefined) conditions.push(eq(products.vendorId, dto.vendorId));
    if (dto.q !== undefined && dto.q !== '') {
      // `%` and `_` typed by the admin are literals, not wildcards.
      const pattern = `%${dto.q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
      const search = or(
        ilike(productReviews.content, pattern),
        ilike(productReviews.reviewerName, pattern),
        ilike(products.name, pattern),
        ilike(vendors.name, pattern),
      );
      if (search !== undefined) conditions.push(search);
    }

    const whereClause = and(...conditions);

    const [totalRes] = await tx
      .select({ val: count() })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .innerJoin(vendors, eq(vendors.id, products.vendorId))
      .where(whereClause);

    const rows = await tx
      .select(this.adminSelection())
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .innerJoin(vendors, eq(vendors.id, products.vendorId))
      .leftJoin(productVariants, eq(productReviews.variantId, productVariants.id))
      .leftJoin(moderators, eq(moderators.id, productReviews.moderatedByUserId))
      .where(whereClause)
      .orderBy(desc(productReviews.createdAt), desc(productReviews.id))
      .limit(dto.limit)
      .offset((dto.page - 1) * dto.limit);

    return { items: rows, total: totalRes?.val ?? 0 };
  }

  async findForAdminById(id: string, tx: Tx): Promise<AdminReviewRow | null> {
    const [row] = await tx
      .select(this.adminSelection())
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .innerJoin(vendors, eq(vendors.id, products.vendorId))
      .leftJoin(productVariants, eq(productReviews.variantId, productVariants.id))
      .leftJoin(moderators, eq(moderators.id, productReviews.moderatedByUserId))
      .where(and(eq(productReviews.id, id), isNull(productReviews.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /**
   * Row lock before a moderation write, so two admins acting on the same
   * review serialise and the second one reads the first one's decision.
   */
  async lockForModeration(
    id: string,
    tx: Tx,
  ): Promise<{ status: ProductReviewStatus; vendorId: string } | null> {
    const [row] = await tx
      .select({ status: productReviews.status, vendorId: products.vendorId })
      .from(productReviews)
      .innerJoin(products, eq(products.id, productReviews.productId))
      .where(and(eq(productReviews.id, id), isNull(productReviews.deletedAt)))
      .for('update', { of: productReviews });

    return row ?? null;
  }

  /**
   * Writes the status and the three moderation columns, nothing else: the
   * customer's rating and words are not the platform's to edit either.
   *
   * Un-hiding keeps `moderation_reason` as the record of why the review was
   * hidden last time; `moderated_by_user_id` and `moderated_at` then name the
   * admin who brought it back (0034 binds the reason to `HIDDEN` only).
   */
  async setModeration(
    id: string,
    input: { status: ProductReviewStatus; actorId: string; reason?: string | undefined },
    tx: Tx,
  ): Promise<void> {
    const now = new Date();
    await tx
      .update(productReviews)
      .set({
        status: input.status,
        moderatedByUserId: input.actorId,
        moderatedAt: now,
        ...(input.reason === undefined ? {} : { moderationReason: input.reason }),
        updatedAt: now,
      })
      .where(eq(productReviews.id, id));
  }

  /**
   * The "Chỉ số đánh giá" tiles in one scan. "Seven days" is a rolling window
   * on the database clock, not calendar days, so the number does not jump at
   * midnight. The low-rating count is of reviews still public: those are the
   * ones an admin may still need to look at.
   */
  async getAdminStats(tx: Tx): Promise<AdminReviewStatsRow> {
    const recent = sql`${productReviews.createdAt} >= now() - interval '7 days'`;
    const [row] = await tx
      .select({
        totalCount: sql<number>`count(*)::int`,
        hiddenCount: sql<number>`(count(*) FILTER (WHERE ${productReviews.status} = 'HIDDEN'))::int`,
        hiddenLast7DaysCount: sql<number>`(count(*) FILTER (WHERE ${productReviews.status} = 'HIDDEN' AND ${productReviews.moderatedAt} >= now() - interval '7 days'))::int`,
        newLast7DaysCount: sql<number>`(count(*) FILTER (WHERE ${recent}))::int`,
        newWithMediaLast7DaysCount: sql<number>`(count(*) FILTER (WHERE ${recent} AND jsonb_array_length(${productReviews.media}) > 0))::int`,
        lowRatingLast7DaysCount: sql<number>`(count(*) FILTER (WHERE ${recent} AND ${productReviews.rating} <= 2 AND ${productReviews.status} = 'APPROVED'))::int`,
        averageRating: sql<
          number | null
        >`(round(avg(${productReviews.rating}) FILTER (WHERE ${productReviews.status} = 'APPROVED'), 1))::float`,
      })
      .from(productReviews)
      .where(isNull(productReviews.deletedAt));

    return {
      totalCount: row?.totalCount ?? 0,
      hiddenCount: row?.hiddenCount ?? 0,
      hiddenLast7DaysCount: row?.hiddenLast7DaysCount ?? 0,
      newLast7DaysCount: row?.newLast7DaysCount ?? 0,
      newWithMediaLast7DaysCount: row?.newWithMediaLast7DaysCount ?? 0,
      lowRatingLast7DaysCount: row?.lowRatingLast7DaysCount ?? 0,
      averageRating: row?.averageRating ?? null,
    };
  }

  async auditModeration(
    input: {
      actorId: string;
      vendorId: string;
      reviewId: string;
      action: 'PRODUCT_REVIEW_HIDDEN' | 'PRODUCT_REVIEW_UNHIDDEN';
      before: ProductReviewStatus;
      after: ProductReviewStatus;
      reason?: string | undefined;
    },
    tx: Tx,
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId: input.actorId,
      vendorId: input.vendorId,
      resourceType: 'ProductReview',
      resourceId: input.reviewId,
      action: input.action,
      beforeState: { status: input.before },
      afterState:
        input.reason === undefined
          ? { status: input.after }
          : { status: input.after, reason: input.reason },
    });
  }
}
