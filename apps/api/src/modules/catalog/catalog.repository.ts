import { Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { banks } from '@/core/database/schema/banks.js';
import { categories } from '@/core/database/schema/categories.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { provinces } from '@/core/database/schema/provinces.js';
import { regions } from '@/core/database/schema/regions.js';
import { wards } from '@/core/database/schema/wards.js';

import {
  type BankEntity,
  type CategoryEntity,
  type MediaAssetEntity,
  type ProvinceEntity,
  type RegionEntity,
  type WardEntity,
} from './catalog.mapper.js';
import { type CreateCategoryDto } from './dto/create-category.dto.js';
import { type UpdateCategoryDto } from './dto/update-category.dto.js';

export interface CategoryWithMedia {
  category: CategoryEntity;
  mediaAsset: MediaAssetEntity | null;
}

export interface ProvinceWithRegion {
  province: ProvinceEntity;
  regionCode: string;
}

@Injectable()
export class CatalogRepository {
  async lockCategory(id: string, tx: Tx): Promise<void> {
    await tx
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, id))
      .for('update');
  }
  async audit(actorId: string, id: string, action: string, tx: Tx): Promise<void> {
    await tx
      .insert(auditLogs)
      .values({ actorId, resourceId: id, resourceType: 'Category', action });
  }

  async lockTree(tx: Tx): Promise<void> {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended('catalog-category-tree', 0))`,
    );
  }

  async hasProducts(id: string, tx: Tx): Promise<boolean> {
    const result = await tx.execute(
      sql`SELECT 1 FROM public.products WHERE category_id = ${id} AND deleted_at IS NULL LIMIT 1`,
    );
    return result.rows.length > 0;
  }

  /** Lấy danh mục public (active, chưa xoá) kèm ảnh */
  async findPublicCategories(tx: Tx): Promise<CategoryWithMedia[]> {
    const rows = await tx
      .select({
        category: categories,
        mediaAsset: mediaAssets,
      })
      .from(categories)
      .leftJoin(mediaAssets, eq(categories.imageAssetId, mediaAssets.id))
      .where(and(eq(categories.isActive, true), isNull(categories.deletedAt)))
      .orderBy(asc(categories.sortOrder), asc(categories.id));

    return rows;
  }

  /** Lấy tất cả danh mục cho Admin (chưa xóa) */
  async findAllCategoriesForAdmin(tx: Tx): Promise<CategoryWithMedia[]> {
    const rows = await tx
      .select({
        category: categories,
        mediaAsset: mediaAssets,
      })
      .from(categories)
      .leftJoin(mediaAssets, eq(categories.imageAssetId, mediaAssets.id))
      .where(isNull(categories.deletedAt))
      .orderBy(asc(categories.sortOrder), asc(categories.id));
    return rows;
  }

  /** Lấy chi tiết category theo ID kèm media */
  async findById(id: string, tx: Tx): Promise<CategoryWithMedia | null> {
    const rows = await tx
      .select({
        category: categories,
        mediaAsset: mediaAssets,
      })
      .from(categories)
      .leftJoin(mediaAssets, eq(categories.imageAssetId, mediaAssets.id))
      .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  /** Tìm category theo slug để check trùng */
  async findBySlug(slug: string, tx: Tx): Promise<CategoryEntity | null> {
    const rows = await tx
      .select()
      .from(categories)
      .where(and(eq(categories.slug, slug), isNull(categories.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  /** Kiểm tra category có chứa con nào đang chưa xóa hay không */
  async countActiveChildren(parentId: string, tx: Tx): Promise<number> {
    const rows = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.parentId, parentId), isNull(categories.deletedAt)));
    return rows.length;
  }

  /** Thêm mới category */
  async insertCategory(dto: CreateCategoryDto, tx: Tx): Promise<CategoryEntity> {
    const [inserted] = await tx
      .insert(categories)
      .values({
        name: dto.name,
        slug: dto.slug,
        parentId: dto.parentId ?? null,
        imageAssetId: dto.imageAssetId ?? null,
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      })
      .returning();
    if (!inserted) {
      throw new Error('Không thể thêm danh mục');
    }
    return inserted;
  }

  /** Cập nhật category */
  async updateCategory(id: string, dto: UpdateCategoryDto, tx: Tx): Promise<CategoryEntity | null> {
    const [updated] = await tx
      .update(categories)
      .set({
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.slug !== undefined && { slug: dto.slug }),
        ...(dto.parentId !== undefined && { parentId: dto.parentId }),
        ...(dto.imageAssetId !== undefined && { imageAssetId: dto.imageAssetId }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        updatedAt: new Date(),
      })
      .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /** Xóa mềm category */
  async softDeleteCategory(id: string, tx: Tx): Promise<CategoryEntity | null> {
    const [deleted] = await tx
      .update(categories)
      .set({
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
      .returning();
    return deleted ?? null;
  }

  /** Lấy danh sách vùng miền public */
  async findPublicRegions(tx: Tx): Promise<RegionEntity[]> {
    return tx
      .select()
      .from(regions)
      .where(eq(regions.isActive, true))
      .orderBy(asc(regions.sortOrder), asc(regions.code));
  }

  /** Lấy phường/xã public của một tỉnh (theo mã tỉnh) */
  async findPublicWardsByProvinceCode(provinceCode: string, tx: Tx): Promise<WardEntity[]> {
    return tx
      .select({
        id: wards.id,
        code: wards.code,
        name: wards.name,
        provinceId: wards.provinceId,
        isActive: wards.isActive,
        createdAt: wards.createdAt,
        updatedAt: wards.updatedAt,
      })
      .from(wards)
      .innerJoin(provinces, eq(wards.provinceId, provinces.id))
      .where(and(eq(wards.isActive, true), eq(provinces.code, provinceCode)))
      .orderBy(asc(wards.name), asc(wards.code));
  }

  /** Lấy danh mục ngân hàng nhận tiền public */
  async findPublicBanks(tx: Tx): Promise<BankEntity[]> {
    return tx
      .select()
      .from(banks)
      .where(eq(banks.isActive, true))
      .orderBy(asc(banks.sortOrder), asc(banks.code));
  }

  /** Lấy danh sách 34 tỉnh thành public (có thể lọc theo mã vùng) */
  async findPublicProvinces(regionCode: string | undefined, tx: Tx): Promise<ProvinceWithRegion[]> {
    const query = tx
      .select({
        province: provinces,
        regionCode: regions.code,
      })
      .from(provinces)
      .innerJoin(regions, eq(provinces.regionId, regions.id))
      .where(
        regionCode
          ? and(eq(provinces.isActive, true), eq(regions.code, regionCode))
          : eq(provinces.isActive, true),
      )
      .orderBy(asc(provinces.code));
    return query;
  }
}
