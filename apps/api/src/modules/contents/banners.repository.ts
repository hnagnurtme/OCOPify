import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  auditLogs,
  banners,
  categories,
  mediaAssets,
  products,
  provinces,
  regions,
  stories,
  vendors,
  type Banner,
  type BannerTargetValue,
  type MediaAsset,
} from '@/core/database/schema/index.js';

import {
  type BannerTarget,
  type CreateBannerDto,
  type QueryAdminBannersDto,
  type UpdateBannerDto,
} from './dto/index.js';

export interface BannerWithAssets {
  banner: Banner;
  desktopAsset: MediaAsset;
  mobileAsset: MediaAsset | null;
}

export interface BannerWithDesktopAsset {
  banner: Banner;
  desktopAsset: MediaAsset;
}

function extractBannerTargetValue(cta: BannerTarget): BannerTargetValue {
  switch (cta.type) {
    case 'PRODUCT':
      return { productSlug: cta.productSlug };
    case 'VENDOR':
      return { vendorSlug: cta.vendorSlug };
    case 'STORY':
      return { storySlug: cta.storySlug };
    case 'CATEGORY':
      return { categorySlug: cta.categorySlug };
    case 'CATALOG': {
      const val: BannerTargetValue = {};
      if (cta.categorySlug !== undefined) val.categorySlug = cta.categorySlug;
      if (cta.regionCode !== undefined) val.regionCode = cta.regionCode;
      if (cta.provinceCode !== undefined) val.provinceCode = cta.provinceCode;
      if (cta.ocopStarRating !== undefined) val.ocopStarRating = cta.ocopStarRating;
      if (cta.isFeatured !== undefined) val.isFeatured = cta.isFeatured;
      return val;
    }
  }
}

@Injectable()
export class BannersRepository {
  private readonly desktopAlias = alias(mediaAssets, 'desktop_assets');
  private readonly mobileAlias = alias(mediaAssets, 'mobile_assets');

  /** Lấy danh sách Banner trang chủ đang hiệu lực cho Storefront */
  async findActivePublicBanners(placement: 'HOME_HERO', tx: Tx): Promise<BannerWithAssets[]> {
    const rows = await tx
      .select({
        banner: banners,
        desktopAsset: this.desktopAlias,
        mobileAsset: this.mobileAlias,
      })
      .from(banners)
      .innerJoin(this.desktopAlias, eq(banners.desktopAssetId, this.desktopAlias.id))
      .leftJoin(this.mobileAlias, eq(banners.mobileAssetId, this.mobileAlias.id))
      .where(
        and(
          eq(banners.placement, placement),
          eq(banners.status, 'PUBLISHED'),
          isNull(banners.deletedAt),
          sql`${banners.startsAt} <= statement_timestamp()`,
          sql`(${banners.endsAt} IS NULL OR ${banners.endsAt} > statement_timestamp())`,
          eq(this.desktopAlias.visibility, 'PUBLIC'),
          eq(this.desktopAlias.status, 'PUBLISHED'),
          isNull(this.desktopAlias.deletedAt),
          sql`(${banners.mobileAssetId} IS NULL OR (${this.mobileAlias.visibility} = 'PUBLIC' AND ${this.mobileAlias.status} = 'PUBLISHED' AND ${this.mobileAlias.deletedAt} IS NULL))`,
        ),
      )
      .orderBy(asc(banners.sortOrder), asc(banners.id))
      .limit(10);

    return rows.map((r) => ({
      banner: r.banner,
      desktopAsset: r.desktopAsset,
      mobileAsset: r.mobileAsset ?? null,
    }));
  }

  /** Khóa bản ghi banner để cập nhật hoặc publish */
  async lockBanner(id: string, tx: Tx): Promise<Banner | null> {
    const [row] = await tx
      .select()
      .from(banners)
      .where(and(eq(banners.id, id), isNull(banners.deletedAt)))
      .for('update')
      .limit(1);

    return row ?? null;
  }

  /** Tìm banner theo ID */
  async findBannerById(id: string, tx: Tx): Promise<BannerWithAssets | null> {
    const [row] = await tx
      .select({
        banner: banners,
        desktopAsset: this.desktopAlias,
        mobileAsset: this.mobileAlias,
      })
      .from(banners)
      .innerJoin(this.desktopAlias, eq(banners.desktopAssetId, this.desktopAlias.id))
      .leftJoin(this.mobileAlias, eq(banners.mobileAssetId, this.mobileAlias.id))
      .where(and(eq(banners.id, id), isNull(banners.deletedAt)))
      .limit(1);

    if (!row) return null;

    return {
      banner: row.banner,
      desktopAsset: row.desktopAsset,
      mobileAsset: row.mobileAsset ?? null,
    };
  }

  /** Danh sách banner cho Admin phân trang */
  async findAdminBanners(
    query: QueryAdminBannersDto,
    tx: Tx,
  ): Promise<{ items: BannerWithDesktopAsset[]; total: number }> {
    const conditions = [isNull(banners.deletedAt)];

    if (query.placement) {
      conditions.push(eq(banners.placement, query.placement));
    }
    if (query.status) {
      conditions.push(eq(banners.status, query.status));
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.limit;

    const [countRow] = await tx.select({ count: count() }).from(banners).where(whereClause);

    // The admin grid shows each banner's picture, so the desktop asset rides
    // along here rather than costing one detail request per card.
    const items = await tx
      .select({ banner: banners, desktopAsset: this.desktopAlias })
      .from(banners)
      .innerJoin(this.desktopAlias, eq(banners.desktopAssetId, this.desktopAlias.id))
      .where(whereClause)
      .orderBy(asc(banners.sortOrder), desc(banners.createdAt))
      .limit(query.limit)
      .offset(offset);

    return {
      items,
      total: countRow?.count ?? 0,
    };
  }

  /** Tạo mới banner (DRAFT) */
  async createBanner(dto: CreateBannerDto, tx: Tx): Promise<Banner> {
    const [created] = await tx
      .insert(banners)
      .values({
        title: dto.title,
        description: dto.description,
        desktopAssetId: dto.desktopAssetId,
        mobileAssetId: dto.mobileAssetId ?? null,
        ctaLabel: dto.cta?.label ?? null,
        targetType: dto.cta?.type ?? null,
        targetValue: dto.cta ? extractBannerTargetValue(dto.cta) : null,
        placement: dto.placement,
        startsAt: new Date(dto.startsAt),
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        sortOrder: dto.sortOrder,
        status: 'DRAFT',
      })
      .returning();

    if (!created) {
      throw new Error('Failed to create banner');
    }

    return created;
  }

  /** Cập nhật thông tin banner */
  async updateBanner(id: string, dto: UpdateBannerDto, tx: Tx): Promise<Banner | null> {
    const updateValues: Partial<typeof banners.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (dto.title !== undefined) updateValues.title = dto.title;
    if (dto.description !== undefined) updateValues.description = dto.description;
    if (dto.desktopAssetId !== undefined) updateValues.desktopAssetId = dto.desktopAssetId;
    if (dto.mobileAssetId !== undefined) updateValues.mobileAssetId = dto.mobileAssetId;
    if (dto.startsAt !== undefined) updateValues.startsAt = new Date(dto.startsAt);
    if (dto.endsAt !== undefined) updateValues.endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    if (dto.sortOrder !== undefined) updateValues.sortOrder = dto.sortOrder;

    if (dto.cta !== undefined) {
      if (dto.cta === null) {
        updateValues.ctaLabel = null;
        updateValues.targetType = null;
        updateValues.targetValue = null;
      } else {
        updateValues.ctaLabel = dto.cta.label;
        updateValues.targetType = dto.cta.type;
        updateValues.targetValue = extractBannerTargetValue(dto.cta);
      }
    }

    const [updated] = await tx
      .update(banners)
      .set(updateValues)
      .where(and(eq(banners.id, id), isNull(banners.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Cập nhật trạng thái xuất bản */
  async setBannerPublication(
    id: string,
    status: 'PUBLISHED' | 'DRAFT',
    publishedAt: Date | null,
    tx: Tx,
  ): Promise<Banner | null> {
    const [updated] = await tx
      .update(banners)
      .set({ status, publishedAt, updatedAt: new Date() })
      .where(and(eq(banners.id, id), isNull(banners.deletedAt)))
      .returning();

    return updated ?? null;
  }

  /** Xóa mềm banner (ARCHIVED) */
  async archiveBanner(id: string, tx: Tx): Promise<void> {
    await tx
      .update(banners)
      .set({ status: 'ARCHIVED', deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(banners.id, id), isNull(banners.deletedAt)));
  }

  /** Ghi audit log */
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
      resourceType: 'Banner',
      resourceId: targetId,
      afterState: payload ?? undefined,
    });
  }

  /** Kiểm tra sản phẩm có đủ điều kiện công khai (catalog_product_is_public) */
  async checkProductIsPublic(slug: string, tx: Tx): Promise<boolean> {
    const [row] = await tx
      .select({
        isPublic: sql<boolean>`public.catalog_product_is_public(${products.id})`,
      })
      .from(products)
      .where(and(eq(products.slug, slug), isNull(products.deletedAt)))
      .limit(1);
    return Boolean(row?.isPublic);
  }

  /** Lấy thông tin vendor theo slug */
  async findVendorBySlug(
    slug: string,
    tx: Tx,
  ): Promise<{ id: string; isActive: boolean; operationalStatus: string } | null> {
    const [row] = await tx
      .select({
        id: vendors.id,
        isActive: vendors.isActive,
        operationalStatus: vendors.operationalStatus,
      })
      .from(vendors)
      .where(and(eq(vendors.slug, slug), isNull(vendors.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Kiểm tra story có đủ điều kiện công khai (story_is_public) */
  async checkStoryIsPublic(slug: string, tx: Tx): Promise<boolean> {
    const [row] = await tx
      .select({
        isPublic: sql<boolean>`public.story_is_public(${stories.id})`,
      })
      .from(stories)
      .where(and(eq(stories.slug, slug), isNull(stories.deletedAt)))
      .limit(1);
    return Boolean(row?.isPublic);
  }

  /** Kiểm tra danh mục có đủ điều kiện công khai (catalog_category_is_public) */
  async checkCategoryIsPublic(slug: string, tx: Tx): Promise<boolean> {
    const [row] = await tx
      .select({
        isPublic: sql<boolean>`public.catalog_category_is_public(${categories.id})`,
      })
      .from(categories)
      .where(and(eq(categories.slug, slug), isNull(categories.deletedAt)))
      .limit(1);
    return Boolean(row?.isPublic);
  }

  /** Kiểm tra vùng miền theo code */
  async findRegionByCode(
    code: string,
    tx: Tx,
  ): Promise<{ id: string; code: string; isActive: boolean } | null> {
    const [row] = await tx
      .select({ id: regions.id, code: regions.code, isActive: regions.isActive })
      .from(regions)
      .where(eq(regions.code, code))
      .limit(1);
    return row ?? null;
  }

  /** Kiểm tra tỉnh thành theo code */
  async findProvinceByCode(
    code: string,
    tx: Tx,
  ): Promise<{ id: string; code: string; regionId: string; isActive: boolean } | null> {
    const [row] = await tx
      .select({
        id: provinces.id,
        code: provinces.code,
        regionId: provinces.regionId,
        isActive: provinces.isActive,
      })
      .from(provinces)
      .where(eq(provinces.code, code))
      .limit(1);
    return row ?? null;
  }
}
