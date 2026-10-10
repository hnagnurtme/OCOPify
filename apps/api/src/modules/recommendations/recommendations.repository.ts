import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import { productCertifications } from '@/core/database/schema/product-certifications.js';
import {
  productInteractions,
  type NewProductInteraction,
} from '@/core/database/schema/product-interactions.js';
import { products } from '@/core/database/schema/products.js';
import { provinces } from '@/core/database/schema/provinces.js';
import type { BrowsingSubject } from '@/modules/browsing-sessions/index.js';
import { ProductNotFoundError } from '@/modules/products/index.js';

import type { CandidateProduct } from './recommendation-ranking.js';
import {
  INTERACTION_WEIGHTS,
  MAX_CANDIDATES_POOL,
  MAX_DAILY_EVENTS_PER_PRODUCT,
  RECENCY_DECAY,
  RETENTION_PERIOD_DAYS,
} from './recommendation.constants.js';

export interface InteractionRecordInput {
  clientEventId: string;
  productId: string;
  eventType: 'PRODUCT_CLICK' | 'PRODUCT_VIEW';
  source: 'HOME_RECOMMENDATIONS' | 'HOME_FLASH_SALE' | 'HOME_FEATURED' | 'PRODUCT_DETAIL';
  occurredAt: string;
}

export interface InteractedProductRow {
  productId: string;
  eventType: 'PRODUCT_CLICK' | 'PRODUCT_VIEW';
  occurredAt: Date;
}

export interface InteractedProductScoreRow {
  productId: string;
  score: number;
}

export interface ProductAffinityMetaRow {
  id: string;
  categoryId: string;
  originProvinceId: string;
  originRegionId: string;
}

@Injectable()
export class RecommendationsRepository {
  /**
   * Xác thực tất cả các productId tham gia batch phải tồn tại và đang được công khai trên storefront.
   * Sử dụng hàm SECURITY DEFINER catalog_product_is_public để kiểm tra hợp lệ dưới mọi context.
   */
  async validateProductsPublic(productIds: string[], tx: Tx): Promise<void> {
    const uniqueProductIds = [...new Set(productIds)];
    if (uniqueProductIds.length === 0) return;

    const result = await tx.execute<{ id: string }>(
      sql`
        SELECT t.id::text
        FROM unnest(ARRAY[${sql.join(
          uniqueProductIds.map((id) => sql`${id}::uuid`),
          sql`, `,
        )}]) AS t(id)
        WHERE public.catalog_product_is_public(t.id)
      `,
    );

    const validSet = new Set(result.rows.map((r) => r.id));
    const missing = uniqueProductIds.find((id) => !validSet.has(id));
    if (missing) {
      throw new ProductNotFoundError(missing);
    }
  }

  /**
   * Ghi batch các sự kiện tương tác vào bảng product_interactions.
   * Idempotent deduplication bằng ON CONFLICT DO NOTHING (không ném lỗi nếu clientEventId trùng lặp).
   */
  async recordInteractionsBatch(
    events: InteractionRecordInput[],
    subject: BrowsingSubject,
    tx: Tx,
  ): Promise<number> {
    if (events.length === 0) return 0;

    await this.validateProductsPublic(
      events.map((e) => e.productId),
      tx,
    );

    const rows: NewProductInteraction[] = events.map((event) => ({
      clientEventId: event.clientEventId,
      productId: event.productId,
      eventType: event.eventType,
      source: event.source,
      occurredAt: new Date(event.occurredAt),
      userId: subject.type === 'USER' ? subject.userId : null,
      browsingSessionId: subject.type === 'VISITOR' ? subject.sessionId : null,
    }));

    const inserted = await tx
      .insert(productInteractions)
      .values(rows)
      .onConflictDoNothing()
      .returning({ id: productInteractions.id });

    return inserted.length;
  }

  /**
   * Truy vấn và tổng hợp điểm tương tác của chủ thể trong cửa sổ 90 ngày trực tiếp trong SQL.
   * - Phân vùng theo (product_id, UTC day) và chọn tối đa 3 sự kiện có trọng số/thời gian cao nhất mỗi ngày.
   * - Tính exponential recency decay (chu kỳ bán rã 14 ngày) và trọng số sự kiện trong SQL.
   * - Sử dụng GREATEST(0.0, ...) để clamp các sự kiện trong tương lai (trong phạm vi clock skew cho phép) về decay = 1.0.
   * - Dẫn xuất tham số từ recommendation.constants.ts (SSOT).
   * - SUM điểm theo product_id trên toàn bộ lịch sử 90 ngày không bị giới hạn 500 events.
   * - Tie-break ổn định với trọng số event, occurred_at và id.
   */
  async getSubjectInteractedProductScores(tx: Tx): Promise<InteractedProductScoreRow[]> {
    const halfLifeSeconds = RECENCY_DECAY.HALF_LIFE_DAYS * 86400.0;
    const clickWeight = INTERACTION_WEIGHTS.PRODUCT_CLICK;
    const viewWeight = INTERACTION_WEIGHTS.PRODUCT_VIEW;
    const maxDailyEvents = MAX_DAILY_EVENTS_PER_PRODUCT;
    const retentionDays = RETENTION_PERIOD_DAYS;

    const result = await tx.execute<{
      product_id: string;
      score: string | number;
    }>(
      sql`
        WITH daily_ranked AS (
          SELECT
            pi.id,
            pi.product_id,
            pi.event_type,
            pi.occurred_at,
            ROW_NUMBER() OVER (
              PARTITION BY pi.product_id, date_trunc('day', pi.occurred_at AT TIME ZONE 'UTC')
              ORDER BY
                (CASE WHEN pi.event_type = 'PRODUCT_CLICK' THEN ${clickWeight}::float ELSE ${viewWeight}::float END) DESC,
                pi.occurred_at DESC,
                pi.id ASC
            ) AS daily_rank
          FROM public.product_interactions pi
          WHERE pi.occurred_at >= statement_timestamp() - (${retentionDays} * interval '1 day')
        ),
        scored_events AS (
          SELECT
            product_id,
            (CASE WHEN event_type = 'PRODUCT_CLICK' THEN ${clickWeight}::float ELSE ${viewWeight}::float END) *
            POWER(0.5, GREATEST(0.0, EXTRACT(EPOCH FROM (statement_timestamp() - occurred_at))) / ${halfLifeSeconds}::float) AS event_score
          FROM daily_ranked
          WHERE daily_rank <= ${maxDailyEvents}
        )
        SELECT
          product_id,
          SUM(event_score)::float AS score
        FROM scored_events
        GROUP BY product_id
        HAVING SUM(event_score) > 0
        ORDER BY score DESC
      `,
    );

    return result.rows.map((r) => ({
      productId: r.product_id,
      score: Number(r.score),
    }));
  }

  /**
   * Lấy metadata danh mục & vùng miền của các sản phẩm đã tương tác (chạy dưới transaction public).
   */
  async getProductsAffinityMetadata(
    productIds: string[],
    tx: Tx,
  ): Promise<ProductAffinityMetaRow[]> {
    const uniqueIds = [...new Set(productIds)];
    if (uniqueIds.length === 0) return [];

    return tx
      .select({
        id: products.id,
        categoryId: products.categoryId,
        originProvinceId: products.originProvinceId,
        originRegionId: provinces.regionId,
      })
      .from(products)
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .where(inArray(products.id, uniqueIds));
  }

  /**
   * Lấy danh sách sản phẩm ứng viên công khai hợp lệ cho storefront để xếp hạng.
   * Chiến lược candidate sampling có chủ đích:
   * 1. Lấy toàn bộ sản phẩm Featured (sắp xếp theo featuredSortOrder asc, publishedAt desc, id asc).
   * 2. Nếu có preferredCategoryIds (personalized mode): lấy sản phẩm mới nhất thuộc các category đó.
   * 3. Lấy sản phẩm mới nhất để khám phá (discovery pool).
   * 4. Gộp và loại trùng theo ID để đảm bảo sản phẩm Featured và sở thích không bị loại bỏ.
   */
  async findCandidateProducts(
    tx: Tx,
    ocopStarRatingFilter?: 3 | 4 | 5,
    preferredCategoryIds?: string[],
  ): Promise<CandidateProduct[]> {
    const baseConditions = [
      sql`public.catalog_product_is_public(${products.id})`,
      eq(productCertifications.isCurrent, true),
      eq(productCertifications.status, 'VERIFIED'),
      isNull(productCertifications.deletedAt),
    ];

    if (ocopStarRatingFilter !== undefined) {
      baseConditions.push(eq(productCertifications.starRating, ocopStarRatingFilter));
    }

    const candidateMap = new Map<string, CandidateProduct>();

    const mapRowToCandidate = (r: {
      id: string;
      categoryId: string;
      originProvinceId: string;
      originRegionId: string;
      vendorId: string;
      isFeatured: boolean;
      featuredSortOrder: number;
      publishedAt: Date | null;
      createdAt: Date;
      ocopStarRating: number;
    }): CandidateProduct => ({
      id: r.id,
      categoryId: r.categoryId,
      originProvinceId: r.originProvinceId,
      originRegionId: r.originRegionId,
      vendorId: r.vendorId,
      isFeatured: r.isFeatured,
      featuredSortOrder: r.featuredSortOrder,
      publishedAt: r.publishedAt ?? r.createdAt,
      ocopStarRating: r.ocopStarRating as 3 | 4 | 5,
    });

    // 1. Featured candidates
    const featuredRows = await tx
      .select({
        id: products.id,
        categoryId: products.categoryId,
        originProvinceId: products.originProvinceId,
        originRegionId: provinces.regionId,
        vendorId: products.vendorId,
        isFeatured: products.isFeatured,
        featuredSortOrder: products.featuredSortOrder,
        publishedAt: products.publishedAt,
        createdAt: products.createdAt,
        ocopStarRating: productCertifications.starRating,
      })
      .from(products)
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(and(...baseConditions, eq(products.isFeatured, true)))
      .orderBy(asc(products.featuredSortOrder), desc(products.publishedAt), asc(products.id))
      .limit(50);

    for (const r of featuredRows) {
      candidateMap.set(r.id, mapRowToCandidate(r));
    }

    // 2. Preferred category candidates (nếu có sở thích từ tương tác)
    if (preferredCategoryIds && preferredCategoryIds.length > 0) {
      const affinityRows = await tx
        .select({
          id: products.id,
          categoryId: products.categoryId,
          originProvinceId: products.originProvinceId,
          originRegionId: provinces.regionId,
          vendorId: products.vendorId,
          isFeatured: products.isFeatured,
          featuredSortOrder: products.featuredSortOrder,
          publishedAt: products.publishedAt,
          createdAt: products.createdAt,
          ocopStarRating: productCertifications.starRating,
        })
        .from(products)
        .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
        .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
        .where(and(...baseConditions, inArray(products.categoryId, preferredCategoryIds)))
        .orderBy(desc(products.publishedAt), asc(products.id))
        .limit(50);

      for (const r of affinityRows) {
        if (!candidateMap.has(r.id)) {
          candidateMap.set(r.id, mapRowToCandidate(r));
        }
      }
    }

    // 3. Newest / Discovery candidates
    const discoveryRows = await tx
      .select({
        id: products.id,
        categoryId: products.categoryId,
        originProvinceId: products.originProvinceId,
        originRegionId: provinces.regionId,
        vendorId: products.vendorId,
        isFeatured: products.isFeatured,
        featuredSortOrder: products.featuredSortOrder,
        publishedAt: products.publishedAt,
        createdAt: products.createdAt,
        ocopStarRating: productCertifications.starRating,
      })
      .from(products)
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(and(...baseConditions))
      .orderBy(desc(products.publishedAt), asc(products.id))
      .limit(MAX_CANDIDATES_POOL);

    for (const r of discoveryRows) {
      if (!candidateMap.has(r.id)) {
        candidateMap.set(r.id, mapRowToCandidate(r));
      }
    }

    return Array.from(candidateMap.values());
  }
}
