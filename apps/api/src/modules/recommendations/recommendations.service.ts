import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

import { TransactionManager } from '@/core/database/transaction.manager.js';
import { UnauthenticatedError } from '@/core/errors/index.js';
import { RedisService } from '@/core/redis/redis.service.js';
import type { BrowsingSubject } from '@/modules/browsing-sessions/index.js';
import { ProductsService, type ProductCard } from '@/modules/products/index.js';

import type {
  QueryProductRecommendationsDto,
  RecordProductInteractionsDto,
  RecommendationMeta,
  RecommendationMode,
} from './dto/index.js';
import {
  RecommendationSnapshotStaleError,
  SubjectRateLimitExceededError,
} from './errors/recommendation.errors.js';
import { rankColdStartProducts, rankPersonalizedProducts } from './recommendation-ranking.js';
import {
  INTERACTIONS_RATE_LIMIT,
  RECOMMENDATION_ALGORITHM_VERSION,
  RECOMMENDATION_SNAPSHOT_TTL_SECONDS,
} from './recommendation.constants.js';
import { RecommendationsRepository } from './recommendations.repository.js';

interface StoredRecommendationSnapshot {
  recommendationId: string;
  ownerScope: string;
  productIds: string[];
  total: number;
  mode: RecommendationMode;
  algorithmVersion: string;
  limit: number;
  ocopStarRating?: 3 | 4 | 5 | undefined;
}

@Injectable()
export class RecommendationsService {
  constructor(
    @Inject(RecommendationsRepository) private readonly repo: RecommendationsRepository,
    @Inject(ProductsService) private readonly productsService: ProductsService,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(PinoLogger) private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(RecommendationsService.name);
  }

  /**
   * Tạo chuỗi định danh chủ thể để gắn quyền sở hữu cache snapshot trong Redis.
   */
  private resolveOwnerScope(subject: BrowsingSubject, requestIp?: string): string {
    switch (subject.type) {
      case 'USER':
        return `user:${subject.userId}`;
      case 'VISITOR':
        return `session:${subject.sessionId}`;
      case 'ANONYMOUS':
        return `anon:${requestIp ?? 'anonymous'}`;
    }
  }

  /**
   * Kiểm tra giới hạn tần suất gửi tương tác theo identity và IP.
   * Sử dụng Lua script nguyên tử trong RedisService để đồng thời tăng biến đếm và thiết lập TTL,
   * tránh tình trạng rò rỉ khóa không có TTL.
   */
  private async checkInteractionsRateLimit(
    subject: BrowsingSubject,
    requestIp?: string,
  ): Promise<void> {
    const keys: string[] = [];
    if (subject.type === 'USER') {
      keys.push(`ratelimit:interactions:user:${subject.userId}`);
    } else if (subject.type === 'VISITOR') {
      keys.push(`ratelimit:interactions:session:${subject.sessionId}`);
    }
    if (requestIp) {
      keys.push(`ratelimit:interactions:ip:${requestIp}`);
    }

    for (const key of keys) {
      const count = await this.redis.incrementWithTtl(key, INTERACTIONS_RATE_LIMIT.TTL_SECONDS);
      if (count > INTERACTIONS_RATE_LIMIT.MAX_REQUESTS) {
        throw new SubjectRateLimitExceededError();
      }
    }
  }

  /**
   * Ghi nhận batch tương tác sản phẩm.
   * Yêu cầu chủ thể hợp lệ (USER hoặc VISITOR), chạy trong transaction tương ứng với RLS.
   */
  async recordInteractions(
    dto: RecordProductInteractionsDto,
    subject: BrowsingSubject,
    requestIp?: string,
  ): Promise<{ recordedCount: number }> {
    if (subject.type === 'ANONYMOUS') {
      throw new UnauthenticatedError(
        'Yêu cầu đăng nhập hoặc phiên duyệt web hợp lệ để ghi nhận tương tác',
      );
    }

    await this.checkInteractionsRateLimit(subject, requestIp);

    let recordedCount = 0;

    if (subject.type === 'USER') {
      recordedCount = await this.txManager.runAsCustomer(subject.userId, (tx) =>
        this.repo.recordInteractionsBatch(dto.events, subject, tx),
      );
    } else {
      recordedCount = await this.txManager.runAsVisitor(subject.sessionId, (tx) =>
        this.repo.recordInteractionsBatch(dto.events, subject, tx),
      );
    }

    return { recordedCount };
  }

  /**
   * Lấy danh sách sản phẩm gợi ý cá nhân hóa hoặc cold-start cho storefront.
   * Sử dụng Redis Snapshot cho phân trang ổn định.
   */
  async getRecommendedProducts(
    dto: QueryProductRecommendationsDto,
    subject: BrowsingSubject,
    requestIp?: string,
  ): Promise<{ items: ProductCard[]; meta: RecommendationMeta }> {
    const ownerScope = this.resolveOwnerScope(subject, requestIp);

    // Kịch bản A: Phân trang trang sau (page > 1) -> Đọc snapshot từ Redis
    if (dto.page > 1) {
      if (!dto.recommendationId) {
        throw new RecommendationSnapshotStaleError();
      }

      const snapshotKey = `rec:snap:${dto.recommendationId}`;
      const rawSnapshot = await this.redis.get(snapshotKey);
      if (!rawSnapshot) {
        throw new RecommendationSnapshotStaleError(dto.recommendationId);
      }

      const snapshot = JSON.parse(rawSnapshot) as StoredRecommendationSnapshot;

      // Chống giả mạo / truy cập chéo snapshot của chủ thể khác
      if (snapshot.ownerScope !== ownerScope) {
        throw new RecommendationSnapshotStaleError(dto.recommendationId);
      }

      // Kiểm tra tính nhất quán của bộ lọc và kích thước trang
      if (
        snapshot.limit !== dto.limit ||
        (snapshot.ocopStarRating ?? undefined) !== (dto.ocopStarRating ?? undefined)
      ) {
        throw new RecommendationSnapshotStaleError(dto.recommendationId);
      }

      const offset = (dto.page - 1) * dto.limit;
      const pageProductIds = snapshot.productIds.slice(offset, offset + dto.limit);

      // Lấy thẻ sản phẩm và re-check điều kiện công khai storefront
      const publicCards = await this.txManager.runAsPublic((tx) =>
        this.productsService.getPublicCardsByIds(pageProductIds, tx),
      );

      // Giữ nguyên thứ tự xếp hạng của snapshot
      const cardMap = new Map(publicCards.map((c) => [c.id, c]));
      const orderedCards = pageProductIds
        .map((id) => cardMap.get(id))
        .filter((c): c is ProductCard => c !== undefined);

      const totalPages = Math.ceil(snapshot.total / dto.limit);

      return {
        items: orderedCards,
        meta: {
          page: dto.page,
          limit: dto.limit,
          total: snapshot.total,
          totalPages,
          mode: snapshot.mode,
          recommendationId: snapshot.recommendationId,
          algorithmVersion: snapshot.algorithmVersion,
        },
      };
    }

    // Kịch bản B: Trang 1 (page = 1) -> Tính toán danh sách xếp hạng mới và tạo Snapshot
    const recommendationId = randomUUID();
    let mode: RecommendationMode = 'COLD_START';
    let orderedProductIds: string[] = [];

    if (subject.type === 'ANONYMOUS') {
      mode = 'ANONYMOUS';
      const candidates = await this.txManager.runAsPublic((tx) =>
        this.repo.findCandidateProducts(tx, dto.ocopStarRating),
      );
      orderedProductIds = rankColdStartProducts(candidates, dto.ocopStarRating);
    } else {
      // Đọc tổng hợp điểm tương tác 90 ngày của chủ thể dưới RLS phù hợp (đã decay và group theo SQL)
      const productScores = await (subject.type === 'USER'
        ? this.txManager.runAsCustomer(subject.userId, (tx) =>
            this.repo.getSubjectInteractedProductScores(tx),
          )
        : this.txManager.runAsVisitor(subject.sessionId, (tx) =>
            this.repo.getSubjectInteractedProductScores(tx),
          ));

      if (productScores.length === 0) {
        // Chủ thể chưa có lịch sử tương tác -> Cold start
        mode = 'COLD_START';
        const candidates = await this.txManager.runAsPublic((tx) =>
          this.repo.findCandidateProducts(tx, dto.ocopStarRating),
        );
        orderedProductIds = rankColdStartProducts(candidates, dto.ocopStarRating);
      } else {
        // Đã có tương tác -> Thuật toán cá nhân hóa behavior-v1
        mode = 'PERSONALIZED';
        const now = new Date();
        const productIds = productScores.map((p) => p.productId);

        const productsMeta = await this.txManager.runAsPublic((tx) =>
          this.repo.getProductsAffinityMetadata(productIds, tx),
        );
        const productMetaMap = new Map(productsMeta.map((p) => [p.id, p]));

        const categoryScores = new Map<string, number>();
        const regionScores = new Map<string, number>();

        for (const { productId, score } of productScores) {
          const meta = productMetaMap.get(productId);
          if (!meta) continue;

          categoryScores.set(meta.categoryId, (categoryScores.get(meta.categoryId) ?? 0) + score);
          regionScores.set(
            meta.originRegionId,
            (regionScores.get(meta.originRegionId) ?? 0) + score,
          );
        }

        const preferredCategoryIds = Array.from(categoryScores.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([catId]) => catId);

        const candidates = await this.txManager.runAsPublic((tx) =>
          this.repo.findCandidateProducts(tx, dto.ocopStarRating, preferredCategoryIds),
        );

        orderedProductIds = rankPersonalizedProducts(
          candidates,
          { categoryScores, regionScores },
          now,
          dto.ocopStarRating,
        );
      }
    }

    // Lưu snapshot vào Redis với TTL 5 phút
    const snapshot: StoredRecommendationSnapshot = {
      recommendationId,
      ownerScope,
      productIds: orderedProductIds,
      total: orderedProductIds.length,
      mode,
      algorithmVersion: RECOMMENDATION_ALGORITHM_VERSION,
      limit: dto.limit,
      ocopStarRating: dto.ocopStarRating,
    };

    let snapshotSaved = false;
    try {
      await this.redis.setWithTtl(
        `rec:snap:${recommendationId}`,
        JSON.stringify(snapshot),
        RECOMMENDATION_SNAPSHOT_TTL_SECONDS,
      );
      snapshotSaved = true;
    } catch (err: unknown) {
      this.logger.warn({ err }, 'Không thể lưu snapshot gợi ý sản phẩm vào Redis');
    }

    // Cắt slice trang đầu
    const pageProductIds = orderedProductIds.slice(0, dto.limit);

    const publicCards = await this.txManager.runAsPublic((tx) =>
      this.productsService.getPublicCardsByIds(pageProductIds, tx),
    );

    const cardMap = new Map(publicCards.map((c) => [c.id, c]));
    const orderedCards = pageProductIds
      .map((id) => cardMap.get(id))
      .filter((c): c is ProductCard => c !== undefined);

    const totalPages = snapshotSaved ? Math.ceil(orderedProductIds.length / dto.limit) : 1;

    return {
      items: orderedCards,
      meta: {
        page: 1,
        limit: dto.limit,
        total: orderedProductIds.length,
        totalPages,
        mode,
        recommendationId: snapshotSaved ? recommendationId : null,
        algorithmVersion: RECOMMENDATION_ALGORITHM_VERSION,
      },
    };
  }
}
