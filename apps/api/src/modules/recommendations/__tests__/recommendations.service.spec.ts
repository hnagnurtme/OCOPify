import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TransactionManager } from '@/core/database/transaction.manager.js';
import { UnauthenticatedError } from '@/core/errors/index.js';
import type { RedisService } from '@/core/redis/redis.service.js';
import type { BrowsingSubject } from '@/modules/browsing-sessions/index.js';
import type { ProductsService, ProductCard } from '@/modules/products/index.js';
import type {
  QueryProductRecommendationsDto,
  RecordProductInteractionsDto,
} from '@/modules/recommendations/dto/index.js';
import {
  RecommendationSnapshotStaleError,
  SubjectRateLimitExceededError,
} from '@/modules/recommendations/errors/recommendation.errors.js';
import type { RecommendationsRepository } from '@/modules/recommendations/recommendations.repository.js';
import { RecommendationsService } from '@/modules/recommendations/recommendations.service.js';

describe('RecommendationsService', () => {
  let service: RecommendationsService;
  let repo: {
    recordInteractionsBatch: ReturnType<typeof vi.fn>;
    getSubjectInteractedProductScores: ReturnType<typeof vi.fn>;
    getProductsAffinityMetadata: ReturnType<typeof vi.fn>;
    findCandidateProducts: ReturnType<typeof vi.fn>;
  };
  let productsService: {
    getPublicCardsByIds: ReturnType<typeof vi.fn>;
  };
  let txManager: {
    runAsCustomer: ReturnType<typeof vi.fn>;
    runAsVisitor: ReturnType<typeof vi.fn>;
    runAsPublic: ReturnType<typeof vi.fn>;
  };
  let redis: {
    get: ReturnType<typeof vi.fn>;
    setWithTtl: ReturnType<typeof vi.fn>;
    increment: ReturnType<typeof vi.fn>;
    incrementWithTtl: ReturnType<typeof vi.fn>;
    expire: ReturnType<typeof vi.fn>;
  };
  let logger: {
    setContext: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
  };

  const sampleCard = (id: string): ProductCard => ({
    id,
    slug: `product-${id}`,
    name: `Product ${id}`,
    summary: 'Summary',
    thumbnail: null,
    origin: null,
    vendor: { id: 'vendor-1', slug: 'vendor-1', displayName: 'Vendor 1' },
    ocopStarRating: 4,
    defaultVariantId: 'var-1',
    defaultVariantName: 'Variant 1',
    priceMinor: 100000,
    currencyCode: 'VND',
    soldCount: 0,
    ratingAverage: null,
    ratingCount: 0,
  });

  beforeEach(() => {
    repo = {
      recordInteractionsBatch: vi.fn(),
      getSubjectInteractedProductScores: vi.fn().mockResolvedValue([]),
      getProductsAffinityMetadata: vi.fn().mockResolvedValue([]),
      findCandidateProducts: vi.fn().mockResolvedValue([]),
    };

    productsService = {
      getPublicCardsByIds: vi
        .fn()
        .mockImplementation((ids: string[]) => Promise.resolve(ids.map(sampleCard))),
    };

    txManager = {
      runAsCustomer: vi
        .fn()
        .mockImplementation((_userId: string, fn: (tx: unknown) => unknown) => fn({})),
      runAsVisitor: vi
        .fn()
        .mockImplementation((_sessionId: string, fn: (tx: unknown) => unknown) => fn({})),
      runAsPublic: vi.fn().mockImplementation((fn: (tx: unknown) => unknown) => fn({})),
    };

    redis = {
      get: vi.fn().mockResolvedValue(null),
      setWithTtl: vi.fn().mockResolvedValue(undefined),
      increment: vi.fn().mockResolvedValue(1),
      incrementWithTtl: vi.fn().mockResolvedValue(1),
      expire: vi.fn().mockResolvedValue(undefined),
    };

    logger = {
      setContext: vi.fn(),
      warn: vi.fn(),
    };

    service = new RecommendationsService(
      repo as unknown as RecommendationsRepository,
      productsService as unknown as ProductsService,
      txManager as unknown as TransactionManager,
      redis as unknown as RedisService,
      logger as unknown as never,
    );
  });

  describe('recordInteractions', () => {
    const dto: RecordProductInteractionsDto = {
      events: [
        {
          clientEventId: '00000000-0000-0000-0000-000000000001',
          productId: '00000000-0000-0000-0000-000000000002',
          eventType: 'PRODUCT_CLICK',
          occurredAt: new Date().toISOString(),
          source: 'HOME_RECOMMENDATIONS',
        },
      ],
    };

    it('ném lỗi UnauthenticatedError khi subject là ANONYMOUS', async () => {
      const subject: BrowsingSubject = { type: 'ANONYMOUS' };
      await expect(service.recordInteractions(dto, subject)).rejects.toThrow(UnauthenticatedError);
    });

    it('chạy trong transaction customer khi subject là USER', async () => {
      const subject: BrowsingSubject = { type: 'USER', userId: 'user-123' };
      repo.recordInteractionsBatch.mockResolvedValue(1);

      const result = await service.recordInteractions(dto, subject);

      expect(txManager.runAsCustomer).toHaveBeenCalledWith('user-123', expect.any(Function));
      expect(repo.recordInteractionsBatch).toHaveBeenCalled();
      expect(result).toEqual({ recordedCount: 1 });
    });

    it('chạy trong transaction visitor khi subject là VISITOR', async () => {
      const subject: BrowsingSubject = {
        type: 'VISITOR',
        sessionId: 'session-456',
        rawToken: 'token',
      };
      repo.recordInteractionsBatch.mockResolvedValue(1);

      const result = await service.recordInteractions(dto, subject);

      expect(txManager.runAsVisitor).toHaveBeenCalledWith('session-456', expect.any(Function));
      expect(repo.recordInteractionsBatch).toHaveBeenCalled();
      expect(result).toEqual({ recordedCount: 1 });
    });

    it('ném lỗi SubjectRateLimitExceededError khi tần suất gọi vượt quá giới hạn', async () => {
      const subject: BrowsingSubject = { type: 'USER', userId: 'user-spammer' };
      redis.incrementWithTtl.mockResolvedValue(61);

      await expect(service.recordInteractions(dto, subject)).rejects.toThrow(
        SubjectRateLimitExceededError,
      );
    });
  });

  describe('getRecommendedProducts (page 1)', () => {
    it('trả về mode ANONYMOUS cho khách chưa xác thực và lưu snapshot', async () => {
      const dto: QueryProductRecommendationsDto = { page: 1, limit: 10 };
      const subject: BrowsingSubject = { type: 'ANONYMOUS' };

      repo.findCandidateProducts.mockResolvedValue([
        {
          id: 'p-1',
          categoryId: 'cat-1',
          originProvinceId: 'prov-1',
          originRegionId: 'reg-1',
          vendorId: 'v-1',
          isFeatured: true,
          featuredSortOrder: 1,
          publishedAt: new Date(),
          ocopStarRating: 5,
        },
      ]);

      const result = await service.getRecommendedProducts(dto, subject, '127.0.0.1');

      expect(result.meta.mode).toBe('ANONYMOUS');
      expect(result.items).toHaveLength(1);
      expect(redis.setWithTtl).toHaveBeenCalledWith(
        expect.stringContaining('rec:snap:'),
        expect.stringContaining('"mode":"ANONYMOUS"'),
        300,
      );
    });

    it('trả về mode COLD_START cho user chưa có lịch sử tương tác', async () => {
      const dto: QueryProductRecommendationsDto = { page: 1, limit: 10 };
      const subject: BrowsingSubject = { type: 'USER', userId: 'user-new' };
      repo.getSubjectInteractedProductScores.mockResolvedValue([]);

      repo.findCandidateProducts.mockResolvedValue([
        {
          id: 'p-2',
          categoryId: 'cat-1',
          originProvinceId: 'prov-1',
          originRegionId: 'reg-1',
          vendorId: 'v-1',
          isFeatured: false,
          featuredSortOrder: null,
          publishedAt: new Date(),
          ocopStarRating: 4,
        },
      ]);

      const result = await service.getRecommendedProducts(dto, subject);

      expect(result.meta.mode).toBe('COLD_START');
      expect(result.items[0]?.id).toBe('p-2');
    });

    it('trả về mode PERSONALIZED khi chủ thể đã có lịch sử tương tác', async () => {
      const dto: QueryProductRecommendationsDto = { page: 1, limit: 10 };
      const subject: BrowsingSubject = { type: 'USER', userId: 'user-active' };

      repo.getSubjectInteractedProductScores.mockResolvedValue([
        {
          productId: 'p-interacted',
          score: 3.0,
        },
      ]);

      repo.getProductsAffinityMetadata.mockResolvedValue([
        {
          id: 'p-interacted',
          categoryId: 'cat-fav',
          originProvinceId: 'prov-1',
          originRegionId: 'reg-fav',
        },
      ]);

      repo.findCandidateProducts.mockResolvedValue([
        {
          id: 'p-normal',
          categoryId: 'cat-other',
          originProvinceId: 'prov-1',
          originRegionId: 'reg-other',
          vendorId: 'v-1',
          isFeatured: false,
          featuredSortOrder: null,
          publishedAt: new Date(),
          ocopStarRating: 4,
        },
        {
          id: 'p-favorite',
          categoryId: 'cat-fav',
          originProvinceId: 'prov-1',
          originRegionId: 'reg-fav',
          vendorId: 'v-2',
          isFeatured: false,
          featuredSortOrder: null,
          publishedAt: new Date(),
          ocopStarRating: 4,
        },
      ]);

      const result = await service.getRecommendedProducts(dto, subject);

      expect(result.meta.mode).toBe('PERSONALIZED');
      // Sản phẩm trùng ngành hàng ưu thích phải xếp trước
      expect(result.items[0]?.id).toBe('p-favorite');
    });

    it('không ném lỗi nếu Redis setWithTtl thất bại, ghi log warning và trả metadata degraded mode', async () => {
      const dto: QueryProductRecommendationsDto = { page: 1, limit: 10 };
      const subject: BrowsingSubject = { type: 'ANONYMOUS' };

      redis.setWithTtl.mockRejectedValue(new Error('Redis connection refused'));
      repo.findCandidateProducts.mockResolvedValue([]);

      const result = await service.getRecommendedProducts(dto, subject);

      expect(result.items).toEqual([]);
      expect(result.meta.recommendationId).toBeNull();
      expect(result.meta.totalPages).toBe(1);
      expect(logger.warn).toHaveBeenCalled();
    });
  });

  describe('getRecommendedProducts (page > 1 & Redis snapshot)', () => {
    it('ném lỗi RecommendationSnapshotStaleError khi page > 1 mà thiếu recommendationId', async () => {
      const dto: QueryProductRecommendationsDto = { page: 2, limit: 10 };
      const subject: BrowsingSubject = { type: 'USER', userId: 'user-1' };

      await expect(service.getRecommendedProducts(dto, subject)).rejects.toThrow(
        RecommendationSnapshotStaleError,
      );
    });

    it('ném lỗi RecommendationSnapshotStaleError khi snapshot trong Redis đã hết hạn hoặc không tồn tại', async () => {
      const dto: QueryProductRecommendationsDto = {
        page: 2,
        limit: 10,
        recommendationId: '00000000-0000-0000-0000-000000000099',
      };
      const subject: BrowsingSubject = { type: 'USER', userId: 'user-1' };
      redis.get.mockResolvedValue(null);

      await expect(service.getRecommendedProducts(dto, subject)).rejects.toThrow(
        RecommendationSnapshotStaleError,
      );
    });

    it('ném lỗi RecommendationSnapshotStaleError khi snapshot thuộc về chủ thể khác (owner scope mismatch)', async () => {
      const dto: QueryProductRecommendationsDto = {
        page: 2,
        limit: 10,
        recommendationId: '00000000-0000-0000-0000-000000000099',
      };
      const subject: BrowsingSubject = { type: 'USER', userId: 'user-attacker' };

      const storedSnapshot = {
        recommendationId: dto.recommendationId,
        ownerScope: 'user:user-victim',
        productIds: ['p-1', 'p-2'],
        total: 2,
        mode: 'PERSONALIZED',
        algorithmVersion: 'behavior-v1',
        limit: 10,
      };
      redis.get.mockResolvedValue(JSON.stringify(storedSnapshot));

      await expect(service.getRecommendedProducts(dto, subject)).rejects.toThrow(
        RecommendationSnapshotStaleError,
      );
    });

    it('ném lỗi RecommendationSnapshotStaleError khi limit bị thay đổi so với snapshot ban đầu', async () => {
      const dto: QueryProductRecommendationsDto = {
        page: 2,
        limit: 20, // Đổi limit từ 10 thành 20
        recommendationId: '00000000-0000-0000-0000-000000000099',
      };
      const subject: BrowsingSubject = { type: 'USER', userId: 'user-owner' };

      const storedSnapshot = {
        recommendationId: dto.recommendationId,
        ownerScope: 'user:user-owner',
        productIds: ['p-1', 'p-2'],
        total: 2,
        mode: 'PERSONALIZED',
        algorithmVersion: 'behavior-v1',
        limit: 10,
      };
      redis.get.mockResolvedValue(JSON.stringify(storedSnapshot));

      await expect(service.getRecommendedProducts(dto, subject)).rejects.toThrow(
        RecommendationSnapshotStaleError,
      );
    });

    it('ném lỗi RecommendationSnapshotStaleError khi ocopStarRating bị thay đổi so với snapshot ban đầu', async () => {
      const dto: QueryProductRecommendationsDto = {
        page: 2,
        limit: 10,
        recommendationId: '00000000-0000-0000-0000-000000000099',
        ocopStarRating: 5, // Đổi filter sao
      };
      const subject: BrowsingSubject = { type: 'USER', userId: 'user-owner' };

      const storedSnapshot = {
        recommendationId: dto.recommendationId,
        ownerScope: 'user:user-owner',
        productIds: ['p-1', 'p-2'],
        total: 2,
        mode: 'PERSONALIZED',
        algorithmVersion: 'behavior-v1',
        limit: 10,
        ocopStarRating: undefined,
      };
      redis.get.mockResolvedValue(JSON.stringify(storedSnapshot));

      await expect(service.getRecommendedProducts(dto, subject)).rejects.toThrow(
        RecommendationSnapshotStaleError,
      );
    });

    it('cắt đúng slice phân trang và giữ nguyên thứ tự snapshot', async () => {
      const dto: QueryProductRecommendationsDto = {
        page: 2,
        limit: 2,
        recommendationId: '00000000-0000-0000-0000-000000000099',
      };
      const subject: BrowsingSubject = { type: 'USER', userId: 'user-owner' };

      const storedSnapshot = {
        recommendationId: dto.recommendationId,
        ownerScope: 'user:user-owner',
        productIds: ['p-1', 'p-2', 'p-3', 'p-4', 'p-5'],
        total: 5,
        mode: 'PERSONALIZED',
        algorithmVersion: 'behavior-v1',
        limit: 2,
      };
      redis.get.mockResolvedValue(JSON.stringify(storedSnapshot));

      const result = await service.getRecommendedProducts(dto, subject);

      expect(productsService.getPublicCardsByIds).toHaveBeenCalledWith(
        ['p-3', 'p-4'],
        expect.anything(),
      );
      expect(result.items.map((i) => i.id)).toEqual(['p-3', 'p-4']);
      expect(result.meta.page).toBe(2);
      expect(result.meta.totalPages).toBe(3);
    });
  });
});
