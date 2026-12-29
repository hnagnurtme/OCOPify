import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '@/integrations/storage/storage.interface.js';

import type {
  CreateProductReviewDto,
  GetReviewMediaUploadUrlDto,
  ReviewMediaPresignedUploadResponseDto,
} from './dto/create-product-review.dto.js';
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
    @Optional() @Inject(STORAGE_PROVIDER) private readonly storage?: StorageProvider,
  ) {}

  /** Lấy Cloudflare R2 Presigned URL để upload ảnh đánh giá sản phẩm */
  async getReviewMediaPresignedUrl(
    userId: string,
    productId: string,
    dto: GetReviewMediaUploadUrlDto,
  ): Promise<ReviewMediaPresignedUploadResponseDto> {
    if (!this.storage) {
      throw new BadRequestException('Dịch vụ lưu trữ Cloudflare R2 chưa được cấu hình.');
    }

    const extensionByMimeType: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const ext = extensionByMimeType[dto.mimeType] ?? 'jpg';
    const storageKey = `reviews/${userId}/${productId}/${randomUUID()}.${ext}`;

    const presigned = await this.storage.generatePresignedUploadUrl({
      path: storageKey,
      mimeType: dto.mimeType,
      maxSizeBytes: dto.fileSizeBytes,
      originalFileName: dto.fileName,
      isPublic: true,
      expiresInSeconds: 900,
    });

    let publicUrl = presigned.publicUrl;
    if (!publicUrl) {
      try {
        publicUrl = this.storage.getPublicUrl(presigned.storageKey);
      } catch {
        publicUrl = `/${presigned.storageKey}`;
      }
    }

    return {
      uploadUrl: presigned.uploadUrl,
      storageKey: presigned.storageKey,
      publicUrl,
    };
  }

  async getProductReviews(
    slug: string,
    dto: QueryProductReviewsDto,
  ): Promise<ProductReviewsResponse> {
    const { items, total, summary } = await this.txManager.runAsPublic(async (tx) => {
      const row = await this.publicRepo.findPublicBySlug(slug, tx);
      if (!row) {
        throw new ProductNotFoundError(slug);
      }
      const [page, ratingSummary] = await Promise.all([
        this.repo.findReviewsByProductId(row.product.id, dto, tx),
        this.repo.getRatingSummary(row.product.id, tx),
      ]);
      return { ...page, summary: ratingSummary };
    });

    // The review keeps the photo its author had that day, often none. Fall back
    // to the photo the account has now; only the URL leaves the admin read.
    const withoutPhoto = [
      ...new Set(
        items.flatMap(({ review }) =>
          review.reviewerAvatarUrl === null && review.userId !== null ? [review.userId] : [],
        ),
      ),
    ];
    const avatars =
      withoutPhoto.length === 0
        ? new Map<string, string>()
        : await this.txManager.runAsAdmin('product-reviews:reviewer-avatars', (tx) =>
            this.repo.findAvatarUrls(withoutPhoto, tx),
          );

    const data = items.map(({ review, variantName }) => ({
      id: review.id,
      reviewerName: review.reviewerName,
      reviewerAvatarUrl: review.reviewerAvatarUrl ?? avatars.get(review.userId ?? '') ?? null,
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
  }

  /**
   * Khách hàng gửi đánh giá cho sản phẩm đã mua sau khi đơn hàng COMPLETED:
   * 1. Xác thực đơn hàng thuộc về user và đang ở trạng thái COMPLETED.
   * 2. Xác thực sản phẩm có trong danh sách order_items của đơn hàng.
   * 3. Lưu đánh giá với isVerifiedPurchase = true.
   */
  async createReview(
    userId: string,
    productId: string,
    dto: CreateProductReviewDto,
  ): Promise<schema.ProductReview> {
    return this.txManager.runAsAdmin('create-product-review', async (tx) => {
      // 1. Kiểm tra đơn hàng
      const [order] = await tx
        .select()
        .from(schema.orders)
        .where(eq(schema.orders.orderCode, dto.orderCode))
        .limit(1);

      if (!order) {
        throw new NotFoundException(`Không tìm thấy đơn hàng #${dto.orderCode}`);
      }
      if (order.buyerId !== userId) {
        throw new ForbiddenException('Bạn không có quyền đánh giá đơn hàng này.');
      }
      if (order.status !== 'COMPLETED') {
        throw new BadRequestException(
          'Chỉ có thể đánh giá sản phẩm sau khi đơn hàng đã hoàn tất thành công.',
        );
      }

      // 2. Kiểm tra sản phẩm trong đơn hàng
      const orderItems = await tx
        .select()
        .from(schema.orderItems)
        .where(
          and(eq(schema.orderItems.orderId, order.id), eq(schema.orderItems.productId, productId)),
        );

      if (orderItems.length === 0) {
        throw new BadRequestException('Sản phẩm này không nằm trong đơn hàng đã mua.');
      }

      // 3. Thông tin người đánh giá
      const [user] = await tx
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, userId))
        .limit(1);

      const reviewerName = user?.fullName ?? 'Khách hàng OCOPify';
      const reviewerAvatarUrl = user?.avatarUrl ?? null;
      const variantId = dto.variantId ?? orderItems[0]?.variantId ?? null;

      // 4. Kiểm tra đã có review trước đó chưa
      const [existing] = await tx
        .select()
        .from(schema.productReviews)
        .where(
          and(
            eq(schema.productReviews.userId, userId),
            eq(schema.productReviews.productId, productId),
          ),
        )
        .limit(1);

      const now = new Date();
      if (existing) {
        const [updated] = await tx
          .update(schema.productReviews)
          .set({
            rating: dto.rating,
            content: dto.content,
            media: dto.media ?? existing.media,
            variantId: variantId ?? existing.variantId,
            reviewerName,
            reviewerAvatarUrl,
            updatedAt: now,
          })
          .where(eq(schema.productReviews.id, existing.id))
          .returning();

        if (!updated) {
          throw new BadRequestException('Không thể cập nhật đánh giá.');
        }
        return updated;
      }

      const [created] = await tx
        .insert(schema.productReviews)
        .values({
          productId,
          variantId,
          userId,
          reviewerName,
          reviewerAvatarUrl,
          rating: dto.rating,
          content: dto.content,
          media: dto.media ?? [],
          isVerifiedPurchase: true,
          status: 'APPROVED',
        })
        .returning();

      if (!created) {
        throw new BadRequestException('Không thể tạo đánh giá.');
      }
      return created;
    });
  }
}
