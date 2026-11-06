import { Inject, Injectable } from '@nestjs/common';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  type QueryVendorReviewsDto,
  type UpsertVendorReviewReplyDto,
} from './dto/query-vendor-reviews.dto.js';
import { ProductReviewNotFoundError, VendorContextRequiredError } from './errors/product.errors.js';
import { type VendorReviewItem, type VendorReviewsResponse } from './products.response.js';
import { ReviewsRepository, type VendorReviewRow } from './reviews.repository.js';

/**
 * What the service hands the controller: `{ items, meta }`, the shape
 * `TransformInterceptor` unwraps into the `{ data, meta }` of
 * `VendorReviewsResponse`. Returning `{ data, meta }` here would be wrapped a
 * second time and reach the client as `data.data`.
 */
export interface VendorReviewsPage {
  items: VendorReviewItem[];
  meta: VendorReviewsResponse['meta'];
}

function toVendorReviewItem(row: VendorReviewRow): VendorReviewItem {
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
    productId: review.productId,
    productName: row.productName,
    productSlug: row.productSlug,
  };
}

/**
 * "Chăm sóc khách hàng" tab one: the shop answering its own reviews.
 *
 * Guarded by `manage Product` rather than `update Vendor` — answering a
 * customer is daily work, so `STAFF` must be able to do it (plan/06 §4.2).
 *
 * Three layers hold the line on what may change: this service names three
 * columns, `products_reviews_access_policy` hides other shops' rows, and
 * `trg_product_reviews_vendor_reply_guard` refuses any other column in vendor
 * mode. The customer's rating and words are not editable by anyone here.
 */
@Injectable()
export class VendorReviewsService {
  constructor(
    @Inject(ReviewsRepository) private readonly repo: ReviewsRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  async listReviews(dto: QueryVendorReviewsDto, user: AuthContext): Promise<VendorReviewsPage> {
    const vendorId = this.requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      const [{ items, total }, awaitingReplyCount] = await Promise.all([
        this.repo.findReviewsForVendor(vendorId, dto, tx),
        this.repo.countAwaitingReply(vendorId, tx),
      ]);

      return {
        items: items.map(toVendorReviewItem),
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
          awaitingReplyCount,
        },
      };
    });
  }

  /** Create or replace the reply — one idempotent operation, hence `PUT`. */
  async upsertReply(
    id: string,
    dto: UpsertVendorReviewReplyDto,
    user: AuthContext,
  ): Promise<VendorReviewItem> {
    return this.writeReply(id, dto.body, user);
  }

  async removeReply(id: string, user: AuthContext): Promise<VendorReviewItem> {
    return this.writeReply(id, null, user);
  }

  private async writeReply(
    id: string,
    reply: string | null,
    user: AuthContext,
  ): Promise<VendorReviewItem> {
    const vendorId = this.requireVendorId(user);

    return this.txManager.runInRequestContext(async (tx) => {
      // 404 rather than 403: a reply attempt on another cooperative's review
      // must not confirm that the id exists (rule 06 §C5).
      const current = await this.readOwnReview(id, vendorId, tx);
      if (current.review.status !== 'APPROVED') throw new ProductReviewNotFoundError(id);

      const updated = await this.repo.setVendorReply(id, reply, tx);
      if (!updated) throw new ProductReviewNotFoundError(id);

      return toVendorReviewItem({ ...current, review: updated });
    });
  }

  private async readOwnReview(id: string, vendorId: string, tx: Tx): Promise<VendorReviewRow> {
    const row = await this.repo.findForVendorById(id, vendorId, tx);
    if (row === null) throw new ProductReviewNotFoundError(id);
    return row;
  }

  private requireVendorId(user: AuthContext): string {
    const vendorId = user.activeVendorId;
    if (vendorId === undefined || vendorId === '') throw new VendorContextRequiredError();
    return vendorId;
  }
}
