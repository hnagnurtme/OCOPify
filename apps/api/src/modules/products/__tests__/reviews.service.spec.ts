import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Tx } from '@/core/database/drizzle.module.js';
import type { TransactionManager } from '@/core/database/transaction.manager.js';
import type { ProductsPublicRepository } from '@/modules/products/products-public.repository.js';
import type { ReviewsRepository } from '@/modules/products/reviews.repository.js';
import { ReviewsService } from '@/modules/products/reviews.service.js';

describe('ReviewsService - Product Review Flow (TDD)', () => {
  let service: ReviewsService;
  let mockRepo: Partial<ReviewsRepository>;
  let mockPublicRepo: Partial<ProductsPublicRepository>;
  let mockTxManager: Partial<TransactionManager>;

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

    service = new ReviewsService(
      mockRepo as ReviewsRepository,
      mockPublicRepo as ProductsPublicRepository,
      mockTxManager as TransactionManager,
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
});
