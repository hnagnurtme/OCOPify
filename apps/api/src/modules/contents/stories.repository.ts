import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, isNull, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  auditLogs,
  mediaAssets,
  provinces,
  regions,
  stories,
  vendors,
  type MediaAsset,
  type Province,
  type Region,
  type Story,
  type Vendor,
} from '@/core/database/schema/index.js';

import {
  type CreateStoryDto,
  type QueryAdminStoriesDto,
  type QueryStoriesDto,
  type UpdateStoryDto,
} from './dto/index.js';

export interface StoryDetailedRow {
  story: Story;
  coverAsset: MediaAsset;
  vendor: Vendor | null;
  province: (Province & { region?: Region | null }) | null;
}

@Injectable()
export class StoriesRepository {
  /** Lấy danh sách câu chuyện công khai */
  async findPublicStories(
    query: QueryStoriesDto,
    tx: Tx,
  ): Promise<{ items: StoryDetailedRow[]; total: number }> {
    const conditions = [
      eq(stories.status, 'PUBLISHED'),
      isNull(stories.deletedAt),
      eq(mediaAssets.visibility, 'PUBLIC'),
      eq(mediaAssets.status, 'PUBLISHED'),
      isNull(mediaAssets.deletedAt),
      // Nếu có vendor thì vendor phải READY_FOR_SALE và active
      sql`(${stories.vendorId} IS NULL OR (${vendors.isActive} = true AND ${vendors.operationalStatus} = 'READY_FOR_SALE' AND ${vendors.deletedAt} IS NULL))`,
      // Nếu có province thì province phải active
      sql`(${stories.provinceId} IS NULL OR (${provinces.isActive} = true))`,
    ];

    if (query.isFeatured !== undefined) {
      conditions.push(eq(stories.isFeatured, query.isFeatured));
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.limit;

    const [countRow] = await tx
      .select({ count: count() })
      .from(stories)
      .innerJoin(mediaAssets, eq(stories.coverAssetId, mediaAssets.id))
      .leftJoin(vendors, eq(stories.vendorId, vendors.id))
      .leftJoin(provinces, eq(stories.provinceId, provinces.id))
      .where(whereClause);

    const rows = await tx
      .select({
        story: stories,
        coverAsset: mediaAssets,
        vendor: vendors,
        province: provinces,
        region: regions,
      })
      .from(stories)
      .innerJoin(mediaAssets, eq(stories.coverAssetId, mediaAssets.id))
      .leftJoin(vendors, eq(stories.vendorId, vendors.id))
      .leftJoin(provinces, eq(stories.provinceId, provinces.id))
      .leftJoin(regions, eq(provinces.regionId, regions.id))
      .where(whereClause)
      .orderBy(
        query.isFeatured ? asc(stories.featuredSortOrder) : desc(stories.publishedAt),
        desc(stories.publishedAt),
        asc(stories.id),
      )
      .limit(query.limit)
      .offset(offset);

    const items: StoryDetailedRow[] = rows.map((r) => ({
      story: r.story,
      coverAsset: r.coverAsset,
      vendor: r.vendor,
      province: r.province
        ? {
            ...r.province,
            region: r.region,
          }
        : null,
    }));

    return {
      items,
      total: countRow?.count ?? 0,
    };
  }

  /** Lấy chi tiết câu chuyện công khai theo slug */
  async findPublicStoryBySlug(slug: string, tx: Tx): Promise<StoryDetailedRow | null> {
    const [row] = await tx
      .select({
        story: stories,
        coverAsset: mediaAssets,
        vendor: vendors,
        province: provinces,
        region: regions,
      })
      .from(stories)
      .innerJoin(mediaAssets, eq(stories.coverAssetId, mediaAssets.id))
      .leftJoin(vendors, eq(stories.vendorId, vendors.id))
      .leftJoin(provinces, eq(stories.provinceId, provinces.id))
      .leftJoin(regions, eq(provinces.regionId, regions.id))
      .where(
        and(
          eq(stories.slug, slug),
          eq(stories.status, 'PUBLISHED'),
          isNull(stories.deletedAt),
          eq(mediaAssets.visibility, 'PUBLIC'),
          eq(mediaAssets.status, 'PUBLISHED'),
          isNull(mediaAssets.deletedAt),
          sql`(${stories.vendorId} IS NULL OR (${vendors.isActive} = true AND ${vendors.operationalStatus} = 'READY_FOR_SALE' AND ${vendors.deletedAt} IS NULL))`,
          sql`(${stories.provinceId} IS NULL OR (${provinces.isActive} = true))`,
        ),
      )
      .limit(1);

    if (!row) return null;

    return {
      story: row.story,
      coverAsset: row.coverAsset,
      vendor: row.vendor,
      province: row.province ? { ...row.province, region: row.region } : null,
    };
  }

  /** Khóa bản ghi story */
  async lockStory(id: string, tx: Tx): Promise<Story | null> {
    const [row] = await tx
      .select()
      .from(stories)
      .where(and(eq(stories.id, id), isNull(stories.deletedAt)))
      .for('update')
      .limit(1);

    return row ?? null;
  }

  /** Tìm story theo ID */
  async findStoryById(id: string, tx: Tx): Promise<StoryDetailedRow | null> {
    const [row] = await tx
      .select({
        story: stories,
        coverAsset: mediaAssets,
        vendor: vendors,
        province: provinces,
        region: regions,
      })
      .from(stories)
      .innerJoin(mediaAssets, eq(stories.coverAssetId, mediaAssets.id))
      .leftJoin(vendors, eq(stories.vendorId, vendors.id))
      .leftJoin(provinces, eq(stories.provinceId, provinces.id))
      .leftJoin(regions, eq(provinces.regionId, regions.id))
      .where(and(eq(stories.id, id), isNull(stories.deletedAt)))
      .limit(1);

    if (!row) return null;

    return {
      story: row.story,
      coverAsset: row.coverAsset,
      vendor: row.vendor,
      province: row.province ? { ...row.province, region: row.region } : null,
    };
  }

  /** Tìm story theo slug */
  async findStoryBySlug(slug: string, tx: Tx): Promise<Story | null> {
    const [row] = await tx
      .select()
      .from(stories)
      .where(and(eq(stories.slug, slug), isNull(stories.deletedAt)))
      .limit(1);

    return row ?? null;
  }

  /** Danh sách stories cho Admin phân trang */
  async findAdminStories(
    query: QueryAdminStoriesDto,
    tx: Tx,
  ): Promise<{ items: StoryDetailedRow[]; total: number }> {
    const conditions = [isNull(stories.deletedAt)];

    if (query.status) {
      conditions.push(eq(stories.status, query.status));
    }
    if (query.isFeatured !== undefined) {
      conditions.push(eq(stories.isFeatured, query.isFeatured));
    }
    if (query.search) {
      conditions.push(ilike(stories.title, `%${query.search}%`));
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.limit;

    const [countRow] = await tx.select({ count: count() }).from(stories).where(whereClause);

    const rows = await tx
      .select({
        story: stories,
        coverAsset: mediaAssets,
        vendor: vendors,
        province: provinces,
        region: regions,
      })
      .from(stories)
      .innerJoin(mediaAssets, eq(stories.coverAssetId, mediaAssets.id))
      .leftJoin(vendors, eq(stories.vendorId, vendors.id))
      .leftJoin(provinces, eq(stories.provinceId, provinces.id))
      .leftJoin(regions, eq(provinces.regionId, regions.id))
      .where(whereClause)
      .orderBy(desc(stories.createdAt))
      .limit(query.limit)
      .offset(offset);

    const items: StoryDetailedRow[] = rows.map((r) => ({
      story: r.story,
      coverAsset: r.coverAsset,
      vendor: r.vendor,
      province: r.province ? { ...r.province, region: r.region } : null,
    }));

    return {
      items,
      total: countRow?.count ?? 0,
    };
  }

  /** Tạo mới story (DRAFT) */
  async createStory(
    dto: CreateStoryDto,
    vendorId: string | null,
    provinceId: string | null,
    tx: Tx,
  ): Promise<Story> {
    const [created] = await tx
      .insert(stories)
      .values({
        title: dto.title,
        slug: dto.slug,
        excerpt: dto.excerpt,
        body: dto.body,
        coverAssetId: dto.coverAssetId,
        vendorId,
        provinceId,
        isFeatured: dto.isFeatured,
        featuredSortOrder: dto.featuredSortOrder,
        status: 'DRAFT',
      })
      .returning();

    if (!created) {
      throw new Error('Failed to create story');
    }

    return created;
  }

  /** Cập nhật story */
  async updateStory(
    id: string,
    dto: UpdateStoryDto,
    vendorId: string | null | undefined,
    provinceId: string | null | undefined,
    tx: Tx,
  ): Promise<Story | null> {
    const updateValues: Partial<typeof stories.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (dto.title !== undefined) updateValues.title = dto.title;
    if (dto.slug !== undefined) updateValues.slug = dto.slug;
    if (dto.excerpt !== undefined) updateValues.excerpt = dto.excerpt;
    if (dto.body !== undefined) updateValues.body = dto.body;
    if (dto.coverAssetId !== undefined) updateValues.coverAssetId = dto.coverAssetId;
    if (vendorId !== undefined) updateValues.vendorId = vendorId;
    if (provinceId !== undefined) updateValues.provinceId = provinceId;
    if (dto.isFeatured !== undefined) updateValues.isFeatured = dto.isFeatured;
    if (dto.featuredSortOrder !== undefined) updateValues.featuredSortOrder = dto.featuredSortOrder;

    const [updated] = await tx
      .update(stories)
      .set(updateValues)
      .where(and(eq(stories.id, id), isNull(stories.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Cập nhật xuất bản */
  async setStoryPublication(
    id: string,
    status: 'PUBLISHED' | 'DRAFT',
    publishedAt: Date | null,
    tx: Tx,
  ): Promise<Story | null> {
    const [updated] = await tx
      .update(stories)
      .set({ status, publishedAt, updatedAt: new Date() })
      .where(and(eq(stories.id, id), isNull(stories.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Xóa mềm story (ARCHIVED) */
  async archiveStory(id: string, tx: Tx): Promise<void> {
    await tx
      .update(stories)
      .set({ status: 'ARCHIVED', deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(stories.id, id), isNull(stories.deletedAt)));
  }

  /** Ghi vết Audit Log */
  async auditMutation(
    actorId: string,
    targetId: string,
    action: string,
    payload: Record<string, unknown> | null,
    tx: Tx,
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId,
      action,
      resourceType: 'Story',
      resourceId: targetId,
      afterState: payload ?? undefined,
    });
  }

  /** Tìm vendor theo slug */
  async findVendorBySlug(
    slug: string,
    tx: Tx,
  ): Promise<{ id: string; isActive: boolean; operationalStatus: string } | null> {
    const [v] = await tx
      .select({
        id: vendors.id,
        isActive: vendors.isActive,
        operationalStatus: vendors.operationalStatus,
      })
      .from(vendors)
      .where(and(eq(vendors.slug, slug), isNull(vendors.deletedAt)))
      .limit(1);
    return v ?? null;
  }

  /** Tìm province theo code */
  async findProvinceByCode(
    code: string,
    tx: Tx,
  ): Promise<{ id: string; isActive: boolean } | null> {
    const [p] = await tx
      .select({ id: provinces.id, isActive: provinces.isActive })
      .from(provinces)
      .where(eq(provinces.code, code))
      .limit(1);
    return p ?? null;
  }

  /** Tìm vendor theo ID */
  async findVendorById(
    id: string,
    tx: Tx,
  ): Promise<{ id: string; isActive: boolean; operationalStatus: string } | null> {
    const [v] = await tx
      .select({
        id: vendors.id,
        isActive: vendors.isActive,
        operationalStatus: vendors.operationalStatus,
      })
      .from(vendors)
      .where(and(eq(vendors.id, id), isNull(vendors.deletedAt)))
      .limit(1);
    return v ?? null;
  }

  /** Tìm province theo ID */
  async findProvinceById(id: string, tx: Tx): Promise<{ id: string; isActive: boolean } | null> {
    const [p] = await tx
      .select({ id: provinces.id, isActive: provinces.isActive })
      .from(provinces)
      .where(eq(provinces.id, id))
      .limit(1);
    return p ?? null;
  }
}
