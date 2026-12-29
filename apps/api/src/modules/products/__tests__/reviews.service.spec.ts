import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { StorageProvider } from '@/integrations/storage/storage.interface.js';
import {
  CreateProductReviewSchema,
  GetReviewMediaUploadUrlSchema,
} from '@/modules/products/dto/create-product-review.dto.js';
import type { ProductsPublicRepository } from '@/modules/products/products-public.repository.js';
import type { ReviewsRepository } from '@/modules/products/reviews.repository.js';
import { ReviewsService } from '@/modules/products/reviews.service.js';

describe('ReviewsService - Product Review Flow (TDD)', () => {
  let service: ReviewsService;
  let mockRepo: Partial<ReviewsRepository>;
  let mockPublicRepo: Partial<ProductsPublicRepository>;
  let mockTxManager: Partial<TransactionManager>;
  let mockStorage: Partial<StorageProvider>;

  const userId = '11111111-1111-1111-1111-111111111111';
  const otherUserId = '99999999-9999-9999-9999-999999999999';
  const productId = '22222222-2222-2222-2222-222222222222';
  const orderId = '33333333-3333-3333-3333-333333333333';
  const orderCode = 'ORD-20261024-COMPLETED';

  const createMockDbQuery = (data: unknown) => {
    const list = Array.isArray(data) ? data : [data];
    const chain: any = {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      for: vi.fn().mockReturnThis(),
      returning: vi.fn().mockImplementation(() => Promise.resolve(list)),
      execute: vi.fn().mockImplementation(() => Promise.resolve(list)),
      then: (resolve: any, reject: any) => Promise.resolve(list).then(resolve, reject),
    };
    return chain;
  };

  const createInsertChain = (data: unknown) => {
    const chain: any = {
      values: vi.fn().mockReturnThis(),
      returning: vi
        .fn()
        .mockImplementation(() => Promise.resolve(Array.isArray(data) ? data : [data])),
      execute: vi
        .fn()
        .mockImplementation(() => Promise.resolve(Array.isArray(data) ? data : [data])),
    };
    return chain;
  };

  let mockTx: any;

  beforeEach(() => {
    mockTx = {
      select: vi.fn(),
      insert: vi.fn().mockImplementation(() => createInsertChain([])),
      update: vi.fn().mockImplementation(() => ({
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue([]),
      })),
    };

    mockTxManager = {
      runAsAdmin: vi.fn().mockImplementation((_tag: string, cb: (tx: Tx) => Promise<unknown>) => {
        return cb(mockTx as unknown as Tx);
      }),
      runAsPublic: vi.fn(),
    };

    mockRepo = {};
    mockPublicRepo = {};
    mockStorage = {
      generatePresignedUploadUrl: vi.fn().mockResolvedValue({
        uploadUrl: 'https://r2.cloudflarestorage.com/mock-upload',
        storageKey: 'reviews/user/prod/mock.jpg',
        publicUrl: 'https://pub-r2.ocopify.vn/reviews/user/prod/mock.jpg',
      }),
    };

    service = new ReviewsService(
      mockRepo as ReviewsRepository,
      mockPublicRepo as ProductsPublicRepository,
      mockTxManager as TransactionManager,
      mockStorage as StorageProvider,
    );
  });

  it('chặn đánh giá nếu không tìm thấy đơn hàng (NotFoundException)', async () => {
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([]));

    await expect(
      service.createReview(userId, productId, {
        orderCode: 'NON_EXISTENT_ORDER',
        rating: 5,
        content: 'Sản phẩm rất ngon và chất lượng',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('chặn đánh giá nếu người dùng không phải người mua đơn hàng (ForbiddenException)', async () => {
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: orderId,
          orderCode,
          buyerId: otherUserId,
          status: 'COMPLETED',
        },
      ]),
    );

    await expect(
      service.createReview(userId, productId, {
        orderCode,
        rating: 5,
        content: 'Sản phẩm rất ngon và chất lượng',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('chặn đánh giá nếu đơn hàng chưa hoàn tất (ví dụ đang PROCESSING / SHIPPING)', async () => {
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: orderId,
          orderCode,
          buyerId: userId,
          status: 'PROCESSING',
        },
      ]),
    );

    await expect(
      service.createReview(userId, productId, {
        orderCode,
        rating: 5,
        content: 'Sản phẩm rất ngon và chất lượng',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('chặn đánh giá nếu sản phẩm không nằm trong đơn hàng đã mua', async () => {
    // 1. Order
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: orderId,
          orderCode,
          buyerId: userId,
          status: 'COMPLETED',
        },
      ]),
    );
    // 2. Order items (empty for this productId)
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([]));

    await expect(
      service.createReview(userId, productId, {
        orderCode,
        rating: 5,
        content: 'Sản phẩm rất ngon và chất lượng',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('tạo thành công đánh giá với isVerifiedPurchase = true khi đủ điều kiện', async () => {
    // 1. Order
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: orderId,
          orderCode,
          buyerId: userId,
          status: 'COMPLETED',
        },
      ]),
    );
    // 2. Order items
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: 'item-1',
          orderId,
          productId,
          variantId: 'var-1',
        },
      ]),
    );
    // 3. User
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: userId,
          fullName: 'Lương Văn Võ',
          avatarUrl: 'https://avatar.com/me.png',
        },
      ]),
    );
    // 4. Existing review (none)
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([]));

    const insertedMockReview = {
      id: 'rev-1',
      productId,
      variantId: 'var-1',
      userId,
      reviewerName: 'Lương Văn Võ',
      reviewerAvatarUrl: 'https://avatar.com/me.png',
      rating: 5,
      content: 'Chè Shan Tuyết thơm ngon, hương vị đậm đà chuẩn OCOP 4 sao!',
      isVerifiedPurchase: true,
      status: 'APPROVED',
    };

    mockTx.insert.mockImplementationOnce(() => createInsertChain(insertedMockReview));

    const result = await service.createReview(userId, productId, {
      orderCode,
      rating: 5,
      content: 'Chè Shan Tuyết thơm ngon, hương vị đậm đà chuẩn OCOP 4 sao!',
    });

    expect(result?.id).toBe('rev-1');
    expect(result?.rating).toBe(5);
    expect(result?.isVerifiedPurchase).toBe(true);
    expect(result?.status).toBe('APPROVED');
  });

  it('lưu thành công đánh giá có đính kèm danh sách 1-3 ảnh thực tế', async () => {
    // 1. Order
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: orderId,
          orderCode,
          buyerId: userId,
          status: 'COMPLETED',
        },
      ]),
    );
    // 2. Order items
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: 'item-1',
          orderId,
          productId,
          variantId: 'var-1',
        },
      ]),
    );
    // 3. User
    mockTx.select.mockImplementationOnce(() =>
      createMockDbQuery([
        {
          id: userId,
          fullName: 'Lương Văn Võ',
          avatarUrl: 'https://avatar.com/me.png',
        },
      ]),
    );
    // 4. Existing review (none)
    mockTx.select.mockImplementationOnce(() => createMockDbQuery([]));

    const insertedMockReviewWithMedia = {
      id: 'rev-2',
      productId,
      variantId: 'var-1',
      userId,
      reviewerName: 'Lương Văn Võ',
      reviewerAvatarUrl: 'https://avatar.com/me.png',
      rating: 5,
      content: 'Chè rất ngon, bao bì nguyên vẹn có tem OCOP 4 sao.',
      media: [
        { type: 'IMAGE', url: 'https://pub.ocopify.vn/reviews/img1.jpg' },
        { type: 'IMAGE', url: 'https://pub.ocopify.vn/reviews/img2.jpg' },
      ],
      isVerifiedPurchase: true,
      status: 'APPROVED',
    };

    mockTx.insert.mockImplementationOnce(() => createInsertChain(insertedMockReviewWithMedia));

    const result = await service.createReview(userId, productId, {
      orderCode,
      rating: 5,
      content: 'Chè rất ngon, bao bì nguyên vẹn có tem OCOP 4 sao.',
      media: [
        { type: 'IMAGE', url: 'https://pub.ocopify.vn/reviews/img1.jpg' },
        { type: 'IMAGE', url: 'https://pub.ocopify.vn/reviews/img2.jpg' },
      ],
    });

    expect(result?.id).toBe('rev-2');
    expect(result?.media).toHaveLength(2);
    expect(result?.media[0]?.url).toBe('https://pub.ocopify.vn/reviews/img1.jpg');
    expect(result?.isVerifiedPurchase).toBe(true);
  });

  it('CreateProductReviewSchema chặn nếu đính kèm quá 3 ảnh', () => {
    const invalidPayload = {
      orderCode,
      rating: 5,
      content: 'Đánh giá sản phẩm xuất sắc',
      media: [
        { type: 'IMAGE', url: 'https://example.com/1.jpg' },
        { type: 'IMAGE', url: 'https://example.com/2.jpg' },
        { type: 'IMAGE', url: 'https://example.com/3.jpg' },
        { type: 'IMAGE', url: 'https://example.com/4.jpg' },
      ],
    };

    const parseResult = CreateProductReviewSchema.safeParse(invalidPayload);
    expect(parseResult.success).toBe(false);
  });

  it('GetReviewMediaUploadUrlSchema validate đúng kích thước <= 5MB và định dạng ảnh hợp lệ', () => {
    const valid = GetReviewMediaUploadUrlSchema.safeParse({
      fileName: 'evidence.png',
      mimeType: 'image/png',
      fileSizeBytes: 2 * 1024 * 1024,
    });
    expect(valid.success).toBe(true);

    const oversized = GetReviewMediaUploadUrlSchema.safeParse({
      fileName: 'huge.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 6 * 1024 * 1024, // > 5MB
    });
    expect(oversized.success).toBe(false);

    const invalidType = GetReviewMediaUploadUrlSchema.safeParse({
      fileName: 'doc.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
    });
    expect(invalidType.success).toBe(false);
  });

  it('getReviewMediaPresignedUrl sinh presigned URL đúng format storageKey', async () => {
    const res = await service.getReviewMediaPresignedUrl(userId, productId, {
      fileName: 'review-1.jpg',
      mimeType: 'image/jpeg',
      fileSizeBytes: 1024 * 500,
    });

    expect(res.uploadUrl).toBe('https://r2.cloudflarestorage.com/mock-upload');
    expect(mockStorage.generatePresignedUploadUrl).toHaveBeenCalledWith(
      expect.objectContaining({
        mimeType: 'image/jpeg',
        maxSizeBytes: 512000,
        isPublic: true,
      }),
    );
  });

  describe('getProductReviews: ảnh người đánh giá', () => {
    const review = (id: string, authorId: string | null, reviewerAvatarUrl: string | null) => ({
      variantName: null,
      review: {
        id,
        userId: authorId,
        reviewerAvatarUrl,
        createdAt: new Date(),
        vendorReplyAt: null,
      },
    });
    const list = async (items: unknown[]) => {
      mockPublicRepo.findPublicBySlug = vi.fn().mockResolvedValue({ product: { id: productId } });
      mockRepo.findReviewsByProductId = vi.fn().mockResolvedValue({ items, total: items.length });
      mockRepo.getRatingSummary = vi.fn().mockResolvedValue({});
      mockRepo.findAvatarUrls = vi
        .fn()
        .mockResolvedValue(new Map([[userId, 'https://avatar.com/now.png']]));
      mockTxManager.runAsPublic = vi
        .fn()
        .mockImplementation((cb: (tx: Tx) => Promise<unknown>) => cb(mockTx as unknown as Tx));
      const response = await service.getProductReviews('tra', { page: 1, limit: 10 });
      return response.data.map((item) => item.reviewerAvatarUrl);
    };

    it('lấy ảnh hiện tại của tài khoản khi đánh giá không lưu ảnh', async () => {
      const urls = await list([
        review('a', userId, null),
        review('b', userId, 'https://avatar.com/then.png'),
        review('c', otherUserId, null),
        review('d', null, null),
      ]);
      expect(urls).toEqual([
        'https://avatar.com/now.png',
        'https://avatar.com/then.png',
        null,
        null,
      ]);
      expect(mockRepo.findAvatarUrls).toHaveBeenCalledWith([userId, otherUserId], mockTx);
    });

    it('không đọc tài khoản khi mọi đánh giá đã có ảnh', async () => {
      await list([review('a', userId, 'https://avatar.com/then.png')]);
      expect(mockTxManager.runAsAdmin).not.toHaveBeenCalled();
    });
  });
});
