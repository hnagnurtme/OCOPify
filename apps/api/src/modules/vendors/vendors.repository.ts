import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, isNull, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { provinces } from '@/core/database/schema/provinces.js';
import { regions } from '@/core/database/schema/regions.js';
import { vendorApplications } from '@/core/database/schema/vendor-applications.js';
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
  async lock(id: string, tx: Tx): Promise<void> {
    await tx.select({ id: vendors.id }).from(vendors).where(eq(vendors.id, id)).for('update');
  }
  async hasAcceptedApplication(id: string, tx: Tx): Promise<boolean> {
    const rows = await tx
      .select({ id: vendorApplications.id })
      .from(vendorApplications)
      .where(
        and(eq(vendorApplications.approvedVendorId, id), eq(vendorApplications.status, 'ACCEPTED')),
      )
      .limit(1);
    return rows.length > 0;
  }
  async isProvinceActive(id: string, tx: Tx): Promise<boolean> {
    const rows = await tx
      .select({ id: provinces.id })
      .from(provinces)
      .innerJoin(regions, eq(regions.id, provinces.regionId))
      .where(and(eq(provinces.id, id), eq(provinces.isActive, true), eq(regions.isActive, true)))
      .limit(1);
    return rows.length > 0;
  }
  async audit(actorId: string, id: string, action: string, tx: Tx): Promise<void> {
    await tx
      .insert(auditLogs)
      .values({ actorId, vendorId: id, resourceId: id, resourceType: 'Vendor', action });
  }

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
      sql`(NOT ${vendors.isFeatured} OR EXISTS (SELECT 1 FROM public.products p WHERE p.vendor_id = ${vendors.id} AND public.catalog_product_is_public(p.id)))`,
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
        publishedProductCount: sql<number>`(SELECT count(*)::int FROM public.products p WHERE p.vendor_id = ${vendors.id} AND public.catalog_product_is_public(p.id))`,
        fiveStarProductCount: sql<number>`(SELECT count(*)::int FROM public.products p JOIN public.product_certifications c ON c.product_id = p.id AND c.is_current AND c.star_rating = 5 WHERE p.vendor_id = ${vendors.id} AND public.catalog_product_is_public(p.id))`,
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
      .orderBy(asc(vendors.featuredSortOrder), desc(vendors.createdAt), asc(vendors.id))
      .limit(dto.limit)
      .offset(offset);
    return { items: rows, total };
  }

  /** Lấy chi tiết gian hàng HTX công khai theo Slug */
  async findPublicBySlug(slug: string, tx: Tx): Promise<VendorQueryResult | null> {
    const rows = await tx
      .select({
        vendor: vendors,
        publishedProductCount: sql<number>`(SELECT count(*)::int FROM public.products p WHERE p.vendor_id = ${vendors.id} AND public.catalog_product_is_public(p.id))`,
        fiveStarProductCount: sql<number>`(SELECT count(*)::int FROM public.products p JOIN public.product_certifications c ON c.product_id = p.id AND c.is_current AND c.star_rating = 5 WHERE p.vendor_id = ${vendors.id} AND public.catalog_product_is_public(p.id))`,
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
        publishedProductCount: sql<number>`(SELECT count(*)::int FROM public.products p WHERE p.vendor_id = ${vendors.id} AND public.catalog_product_is_public(p.id))`,
        fiveStarProductCount: sql<number>`(SELECT count(*)::int FROM public.products p JOIN public.product_certifications c ON c.product_id = p.id AND c.is_current AND c.star_rating = 5 WHERE p.vendor_id = ${vendors.id} AND public.catalog_product_is_public(p.id))`,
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
      .orderBy(desc(vendors.createdAt), asc(vendors.id))
      .limit(dto.limit)
      .offset(offset);
    return { items: rows, total };
  }

  /** Lấy chi tiết Vendor theo ID (Admin) */
  async findById(id: string, tx: Tx): Promise<VendorQueryResult | null> {
    const rows = await tx
      .select({
        vendor: vendors,
        publishedProductCount: sql<number>`(SELECT count(*)::int FROM public.products p WHERE p.vendor_id = ${vendors.id} AND public.catalog_product_is_public(p.id))`,
        fiveStarProductCount: sql<number>`(SELECT count(*)::int FROM public.products p JOIN public.product_certifications c ON c.product_id = p.id AND c.is_current AND c.star_rating = 5 WHERE p.vendor_id = ${vendors.id} AND public.catalog_product_is_public(p.id))`,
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
