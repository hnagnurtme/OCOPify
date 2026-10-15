import { Inject, Injectable } from '@nestjs/common';

import { TransactionManager } from '@/core/database/transaction.manager.js';

import type { QueryProductReviewsDto } from './dto/query-product-reviews.dto.js';
import { ProductNotFoundError } from './errors/product.errors.js';
import { ProductsPublicRepository } from './products-public.repository.js';
import type { ProductReviewsResponse } from './products.response.js';
import { ReviewsRepository } from './reviews.repository.js';

@Injectable()
export class ReviewsService {
  constructor(
    @Inject(ReviewsRepository) private readonly repo: ReviewsRepository,
    @Inject(ProductsPublicRepository) private readonly publicRepo: ProductsPublicRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
  ) {}

  async getProductReviews(
    slug: string,
    dto: QueryProductReviewsDto,
  ): Promise<ProductReviewsResponse> {
    return this.txManager.runAsPublic(async (tx) => {
      const row = await this.publicRepo.findPublicBySlug(slug, tx);
      if (!row) {
        throw new ProductNotFoundError(slug);
      }
      const [{ items, total }, summary] = await Promise.all([
        this.repo.findReviewsByProductId(row.product.id, dto, tx),
        this.repo.getRatingSummary(row.product.id, tx),
      ]);
      const data = items.map(({ review, variantName }) => ({
        id: review.id,
        reviewerName: review.reviewerName,
        reviewerAvatarUrl: review.reviewerAvatarUrl,
        rating: review.rating,
        content: review.content,
        media: review.media,
        variantName,
        isVerifiedPurchase: review.isVerifiedPurchase,
        helpfulCount: review.helpfulCount,
        vendorReply: review.vendorReply,
        vendorReplyAt: review.vendorReplyAt?.toISOString() ?? null,
        createdAt: review.createdAt.toISOString(),
      }));
      return {
        data,
        summary,
        meta: {
          page: dto.page,
          limit: dto.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / dto.limit),
        },
      };
    });
  }
}
