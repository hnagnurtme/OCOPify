import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, isNull, or, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { type Tx } from '@/core/database/drizzle.module.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { provinces } from '@/core/database/schema/provinces.js';
import { regions } from '@/core/database/schema/regions.js';
import { vendors } from '@/core/database/schema/vendors.js';

import {
  type QueryAdminVendorsDto,
  type QueryPublicVendorsDto,
  type UpdateVendorFeaturedDto,
  type UpdateVendorOperationDto,
  type UpdateVendorProfileDto,
} from './dto/index.js';
import { type VendorEntity, type VendorQueryResult } from './vendor.mapper.js';

@Injectable()
export class VendorsRepository {
  private readonly logoAlias = alias(mediaAssets, 'logo_asset');
  private readonly coverAlias = alias(mediaAssets, 'cover_asset');

  /** Lấy danh sách gian hàng Vendor công khai (StoreFront) */
  async findPublicVendors(
    dto: QueryPublicVendorsDto,
    tx: Tx,
  ): Promise<{ items: VendorQueryResult[]; total: number }> {
    const conditions: (SQL | undefined)[] = [
      eq(vendors.isActive, true),
      eq(vendors.operationalStatus, 'READY_FOR_SALE'),
      isNull(vendors.deletedAt),
    ];
    if (dto.isFeatured !== undefined) {
      conditions.push(eq(vendors.isFeatured, dto.isFeatured));
    }
    if (dto.provinceCode) {
      conditions.push(eq(provinces.code, dto.provinceCode));
    }
    if (dto.search) {
      const term = `%${dto.search}%`;
      conditions.push(or(ilike(vendors.name, term), ilike(vendors.displayName, term)));
    }
    const whereClause = and(...conditions);
    // 1. Đếm tổng số
    const [totalResult] = await tx
      .select({ val: count() })
      .from(vendors)
      .leftJoin(provinces, eq(vendors.provinceId, provinces.id))
      .where(whereClause);
    const total = totalResult?.val ?? 0;
    // 2. Lấy dữ liệu phân trang
    const offset = (dto.page - 1) * dto.limit;
    const rows = await tx
      .select({
        vendor: vendors,
        logoAsset: this.logoAlias,
        coverAsset: this.coverAlias,
        province: provinces,
        region: regions,
      })
      .from(vendors)
      .leftJoin(this.logoAlias, eq(vendors.logoAssetId, this.logoAlias.id))
      .leftJoin(this.coverAlias, eq(vendors.coverAssetId, this.coverAlias.id))
      .leftJoin(provinces, eq(vendors.provinceId, provinces.id))
      .leftJoin(regions, eq(provinces.regionId, regions.id))
      .where(whereClause)
      .orderBy(asc(vendors.featuredSortOrder), desc(vendors.createdAt))
      .limit(dto.limit)
      .offset(offset);
    return { items: rows, total };
  }

  /** Lấy chi tiết gian hàng HTX công khai theo Slug */
  async findPublicBySlug(slug: string, tx: Tx): Promise<VendorQueryResult | null> {
    const rows = await tx
      .select({
        vendor: vendors,
        logoAsset: this.logoAlias,
        coverAsset: this.coverAlias,
        province: provinces,
        region: regions,
      })
      .from(vendors)
      .leftJoin(this.logoAlias, eq(vendors.logoAssetId, this.logoAlias.id))
      .leftJoin(this.coverAlias, eq(vendors.coverAssetId, this.coverAlias.id))
      .leftJoin(provinces, eq(vendors.provinceId, provinces.id))
      .leftJoin(regions, eq(provinces.regionId, regions.id))
      .where(
        and(
          eq(vendors.slug, slug),
          eq(vendors.isActive, true),
          eq(vendors.operationalStatus, 'READY_FOR_SALE'),
          isNull(vendors.deletedAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  /** Admin lấy danh sách toàn bộ gian hàng HTX */
  async findAllForAdmin(
    dto: QueryAdminVendorsDto,
    tx: Tx,
  ): Promise<{ items: VendorQueryResult[]; total: number }> {
    const conditions: (SQL | undefined)[] = [isNull(vendors.deletedAt)];
    if (dto.operationalStatus) {
      conditions.push(eq(vendors.operationalStatus, dto.operationalStatus));
    }
    if (dto.isFeatured !== undefined) {
      conditions.push(eq(vendors.isFeatured, dto.isFeatured));
    }
    if (dto.isActive !== undefined) {
      conditions.push(eq(vendors.isActive, dto.isActive));
    }
    if (dto.search) {
      const term = `%${dto.search}%`;
      conditions.push(or(ilike(vendors.name, term), ilike(vendors.displayName, term)));
    }
    const whereClause = and(...conditions);
    const [totalResult] = await tx.select({ val: count() }).from(vendors).where(whereClause);
    const total = totalResult?.val ?? 0;
    const offset = (dto.page - 1) * dto.limit;
    const rows = await tx
      .select({
        vendor: vendors,
        logoAsset: this.logoAlias,
        coverAsset: this.coverAlias,
        province: provinces,
        region: regions,
      })
      .from(vendors)
      .leftJoin(this.logoAlias, eq(vendors.logoAssetId, this.logoAlias.id))
      .leftJoin(this.coverAlias, eq(vendors.coverAssetId, this.coverAlias.id))
      .leftJoin(provinces, eq(vendors.provinceId, provinces.id))
      .leftJoin(regions, eq(provinces.regionId, regions.id))
      .where(whereClause)
      .orderBy(desc(vendors.createdAt))
      .limit(dto.limit)
      .offset(offset);
    return { items: rows, total };
  }

  /** Lấy chi tiết Vendor theo ID (Admin) */
  async findById(id: string, tx: Tx): Promise<VendorQueryResult | null> {
    const rows = await tx
      .select({
        vendor: vendors,
        logoAsset: this.logoAlias,
        coverAsset: this.coverAlias,
        province: provinces,
        region: regions,
      })
      .from(vendors)
      .leftJoin(this.logoAlias, eq(vendors.logoAssetId, this.logoAlias.id))
      .leftJoin(this.coverAlias, eq(vendors.coverAssetId, this.coverAlias.id))
      .leftJoin(provinces, eq(vendors.provinceId, provinces.id))
      .leftJoin(regions, eq(provinces.regionId, regions.id))
      .where(and(eq(vendors.id, id), isNull(vendors.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  /** Cập nhật profile vendor */
  async updateProfile(
    id: string,
    dto: UpdateVendorProfileDto,
    tx: Tx,
  ): Promise<VendorEntity | null> {
    const [updated] = await tx
      .update(vendors)
      .set({
        ...(dto.displayName !== undefined && { displayName: dto.displayName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.hotline !== undefined && { hotline: dto.hotline }),
        ...(dto.logoAssetId !== undefined && { logoAssetId: dto.logoAssetId }),
        ...(dto.coverAssetId !== undefined && { coverAssetId: dto.coverAssetId }),
        ...(dto.provinceId !== undefined && { provinceId: dto.provinceId }),
        updatedAt: new Date(),
      })
      .where(and(eq(vendors.id, id), isNull(vendors.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /** Cập nhật trạng thái vận hành */
  async updateOperation(
    id: string,
    dto: UpdateVendorOperationDto,
    tx: Tx,
  ): Promise<VendorEntity | null> {
    const [updated] = await tx
      .update(vendors)
      .set({
        operationalStatus: dto.operationalStatus,
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        updatedAt: new Date(),
      })
      .where(and(eq(vendors.id, id), isNull(vendors.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /** Cập nhật tiêu biểu featured */
  async updateFeatured(
    id: string,
    dto: UpdateVendorFeaturedDto,
    tx: Tx,
  ): Promise<VendorEntity | null> {
    const [updated] = await tx
      .update(vendors)
      .set({
        isFeatured: dto.isFeatured,
        featuredSortOrder: dto.featuredSortOrder,
        updatedAt: new Date(),
      })
      .where(and(eq(vendors.id, id), isNull(vendors.deletedAt)))
      .returning();
    return updated ?? null;
  }
}
