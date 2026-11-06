import { Inject, Injectable } from '@nestjs/common';

import { CacheService } from '@/core/cache/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import type {
  AdminReviewItem,
  AdminReviewPage,
  AdminReviewStats,
} from './admin-reviews.response.js';
import type { QueryAdminReviewsDto } from './dto/query-admin-reviews.dto.js';
import {
  AdminProductReviewNotFoundError,
  ProductReviewAlreadyHiddenError,
} from './errors/product.errors.js';
import { ReviewsRepository, type AdminReviewRow } from './reviews.repository.js';

export function toAdminReviewItem(row: AdminReviewRow): AdminReviewItem {
  const { review } = row;

  return {
    id: review.id,
    reviewerName: review.reviewerName,
    reviewerAvatarUrl: review.reviewerAvatarUrl,
    rating: review.rating,
    content: review.content,
    media: review.media,
    variantName: row.variantName,
    isVerifiedPurchase: review.isVerifiedPurchase,
    helpfulCount: review.helpfulCount,
    vendorReply: review.vendorReply,
    vendorReplyAt: review.vendorReplyAt?.toISOString() ?? null,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
    status: review.status,
    moderationReason: review.moderationReason,
    moderatedAt: review.moderatedAt?.toISOString() ?? null,
    moderatedByName: row.moderatedByName,
    product: { id: review.productId, name: row.productName, slug: row.productSlug },
    vendor: { id: row.vendorId, name: row.vendorName, slug: row.vendorSlug },
  };
}

/**
 * `/admin/reviews` — moderation after publication (Q38).
 *
 * A review goes public the moment a customer writes it; the platform can hide
 * it later, with a reason, and bring it back. No pre-moderation, no automatic
 * flags, no user reports (plan/09 §7.1).
 *
 * Every write runs in `admin` mode, writes `audit_logs` in the same
 * transaction, and retires the catalog cache after the commit: the product
 * detail page caches its rating summary, and a hidden review must stop
 * counting there as soon as it stops showing.
 */
@Injectable()
export class AdminReviewsService {
  constructor(
    @Inject(ReviewsRepository) private readonly repo: ReviewsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(CacheService) private readonly cache: CacheService,
  ) {}

  async list(dto: QueryAdminReviewsDto, actorId: string): Promise<AdminReviewPage> {
    return this.txManager.runAsAdmin(`admin-reviews:list:${actorId}`, async (tx) => {
      const { items, total } = await this.repo.findReviewsForAdmin(dto, tx);
      return {
        items: items.map(toAdminReviewItem),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
        },
      };
    });
  }

  async getStats(actorId: string): Promise<AdminReviewStats> {
    return this.txManager.runAsAdmin(`admin-reviews:stats:${actorId}`, (tx) =>
      this.repo.getAdminStats(tx),
    );
  }

  async hide(id: string, reason: string, actorId: string): Promise<AdminReviewItem> {
    const result = await this.txManager.runAsAdmin(`admin-reviews:hide:${actorId}`, async (tx) => {
      const current = await this.repo.lockForModeration(id, tx);
      if (current === null) throw new AdminProductReviewNotFoundError(id);
      if (current.status === 'HIDDEN') throw new ProductReviewAlreadyHiddenError(id);

      await this.repo.setModeration(id, { status: 'HIDDEN', actorId, reason }, tx);
      await this.repo.auditModeration(
        {
          actorId,
          vendorId: current.vendorId,
          reviewId: id,
          action: 'PRODUCT_REVIEW_HIDDEN',
          before: current.status,
          after: 'HIDDEN',
          reason,
        },
        tx,
      );
      return this.readOne(id, tx);
    });
    await this.cache.invalidateCatalog();
    return result;
  }

  /**
   * Idempotent, as a `DELETE` should be: un-hiding a review that is already
   * public changes nothing and writes no audit entry.
   */
  async unhide(id: string, actorId: string): Promise<AdminReviewItem> {
    const { item, changed } = await this.txManager.runAsAdmin(
      `admin-reviews:unhide:${actorId}`,
      async (tx) => {
        const current = await this.repo.lockForModeration(id, tx);
        if (current === null) throw new AdminProductReviewNotFoundError(id);
        if (current.status === 'APPROVED') {
          return { item: await this.readOne(id, tx), changed: false };
        }

        await this.repo.setModeration(id, { status: 'APPROVED', actorId }, tx);
        await this.repo.auditModeration(
          {
            actorId,
            vendorId: current.vendorId,
            reviewId: id,
            action: 'PRODUCT_REVIEW_UNHIDDEN',
            before: current.status,
            after: 'APPROVED',
          },
          tx,
        );
        return { item: await this.readOne(id, tx), changed: true };
      },
    );
    if (changed) await this.cache.invalidateCatalog();
    return item;
  }

  private async readOne(id: string, tx: Tx): Promise<AdminReviewItem> {
    const row = await this.repo.findForAdminById(id, tx);
    if (row === null) throw new AdminProductReviewNotFoundError(id);
    return toAdminReviewItem(row);
  }
}
