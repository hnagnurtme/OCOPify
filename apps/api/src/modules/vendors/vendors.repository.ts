import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { categories } from '@/core/database/schema/categories.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { productCertifications } from '@/core/database/schema/product-certifications.js';
import { productImages } from '@/core/database/schema/product-images.js';
import { productVariants } from '@/core/database/schema/product-variants.js';
import { products } from '@/core/database/schema/products.js';
import { provinces } from '@/core/database/schema/provinces.js';
import { regions } from '@/core/database/schema/regions.js';
import { stories } from '@/core/database/schema/stories.js';
import { vendorApplications } from '@/core/database/schema/vendor-applications.js';
import {
  vendorCollectionProducts,
  vendorCollections,
} from '@/core/database/schema/vendor-collections.js';
import { vendorSuspensions } from '@/core/database/schema/vendor-suspensions.js';
import { vendorVouchers } from '@/core/database/schema/vendor-vouchers.js';
import { vendors } from '@/core/database/schema/vendors.js';

import {
  type QueryAdminVendorsDto,
  type QueryPublicVendorsDto,
  type UpdateVendorFeaturedDto,
  type UpdateVendorOperationDto,
  type UpdateVendorProfileDto,
} from './dto/index.js';
import { type VendorEntity, type VendorQueryResult } from './vendor.mapper.js';

/** How many product thumbnails a collection card previews. */
const COLLECTION_PREVIEW_THUMBNAILS = 4;

@Injectable()
export class VendorsRepository {
  async lock(id: string, tx: Tx): Promise<void> {
    await tx.select({ id: vendors.id }).from(vendors).where(eq(vendors.id, id)).for('update');
  }
  /** The vendor's open (not yet lifted) suspension, if any. At most one exists. */
  async findOpenSuspension(id: string, tx: Tx): Promise<{ minLiftedAt: Date } | undefined> {
    const rows = await tx
      .select({ minLiftedAt: vendorSuspensions.minLiftedAt })
      .from(vendorSuspensions)
      .where(and(eq(vendorSuspensions.vendorId, id), isNull(vendorSuspensions.liftedAt)))
      .limit(1);
    return rows[0];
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
        ratingAverage: sql<
          number | null
        >`(SELECT round(avg(pr.rating)::numeric, 1)::float FROM public.products_reviews pr JOIN public.products p ON p.id = pr.product_id WHERE p.vendor_id = ${vendors.id} AND pr.status = 'APPROVED' AND pr.deleted_at IS NULL)`,
        ratingCount: sql<number>`(SELECT count(*)::int FROM public.products_reviews pr JOIN public.products p ON p.id = pr.product_id WHERE p.vendor_id = ${vendors.id} AND pr.status = 'APPROVED' AND pr.deleted_at IS NULL)`,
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
        ratingAverage: sql<
          number | null
        >`(SELECT round(avg(pr.rating)::numeric, 1)::float FROM public.products_reviews pr JOIN public.products p ON p.id = pr.product_id WHERE p.vendor_id = ${vendors.id} AND pr.status = 'APPROVED' AND pr.deleted_at IS NULL)`,
        ratingCount: sql<number>`(SELECT count(*)::int FROM public.products_reviews pr JOIN public.products p ON p.id = pr.product_id WHERE p.vendor_id = ${vendors.id} AND pr.status = 'APPROVED' AND pr.deleted_at IS NULL)`,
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

  /** Lấy danh sách Voucher còn hiệu lực của gian hàng theo Slug */
  async findActiveVouchersByVendorSlug(
    slug: string,
    tx: Tx,
  ): Promise<(typeof vendorVouchers.$inferSelect)[]> {
    const now = new Date();
    return tx
      .select({ voucher: vendorVouchers })
      .from(vendorVouchers)
      .innerJoin(vendors, eq(vendorVouchers.vendorId, vendors.id))
      .where(
        and(
          eq(vendors.slug, slug),
          eq(vendors.isActive, true),
          eq(vendors.operationalStatus, 'READY_FOR_SALE'),
          isNull(vendors.deletedAt),
          eq(vendorVouchers.isActive, true),
          gt(vendorVouchers.expiresAt, now),
          isNull(vendorVouchers.deletedAt),
        ),
      )
      .orderBy(asc(vendorVouchers.expiresAt), desc(vendorVouchers.createdAt))
      .then((rows) => rows.map((r) => r.voucher));
  }

  /** Lấy danh sách bộ sưu tập của gian hàng kèm số lượng & preview ảnh sản phẩm */
  async findCollectionsByVendorSlug(
    slug: string,
    page: number,
    limit: number,
    tx: Tx,
  ): Promise<{
    items: {
      collection: typeof vendorCollections.$inferSelect;
      coverAsset: typeof mediaAssets.$inferSelect | null;
      productCount: number;
      previewThumbnailKeys: string[];
    }[];
    total: number;
  }> {
    const whereClause = and(
      eq(vendors.slug, slug),
      eq(vendors.isActive, true),
      eq(vendors.operationalStatus, 'READY_FOR_SALE'),
      isNull(vendors.deletedAt),
      eq(vendorCollections.isActive, true),
      isNull(vendorCollections.deletedAt),
    );

    const [totalResult] = await tx
      .select({ val: count() })
      .from(vendorCollections)
      .innerJoin(vendors, eq(vendorCollections.vendorId, vendors.id))
      .where(whereClause);

    const total = totalResult?.val ?? 0;
    const offset = (page - 1) * limit;

    const collections = await tx
      .select({
        collection: vendorCollections,
        coverAsset: mediaAssets,
        productCount: sql<number>`(SELECT count(*)::int FROM public.vendor_collection_products vcp JOIN public.products p ON p.id = vcp.product_id WHERE vcp.collection_id = ${vendorCollections.id} AND public.catalog_product_is_public(p.id))`,
      })
      .from(vendorCollections)
      .innerJoin(vendors, eq(vendorCollections.vendorId, vendors.id))
      .leftJoin(mediaAssets, eq(vendorCollections.coverAssetId, mediaAssets.id))
      .where(whereClause)
      .orderBy(asc(vendorCollections.sortOrder), desc(vendorCollections.createdAt))
      .limit(limit)
      .offset(offset);

    const thumbnailKeysByCollection = await this.findCollectionPreviewThumbnails(
      collections.map((row) => row.collection.id),
      tx,
    );

    const items = collections.map((row) => ({
      collection: row.collection,
      coverAsset: row.coverAsset,
      productCount: row.productCount,
      previewThumbnailKeys: thumbnailKeysByCollection.get(row.collection.id) ?? [],
    }));

    return { items, total };
  }

  /**
   * Lấy ảnh preview cho nhiều bộ sưu tập trong một truy vấn.
   *
   * `row_number()` cắt lấy `COLLECTION_PREVIEW_THUMBNAILS` ảnh đầu của từng bộ
   * sưu tập ngay trong Postgres, thay cho một truy vấn `LIMIT 4` cho mỗi dòng.
   * Một trang 12 bộ sưu tập vì thế tốn một lượt đi mạng thay vì mười hai.
   */
  private async findCollectionPreviewThumbnails(
    collectionIds: string[],
    tx: Tx,
  ): Promise<Map<string, string[]>> {
    const keysByCollection = new Map<string, string[]>();
    if (collectionIds.length === 0) return keysByCollection;

    const ranked = tx
      .select({
        collectionId: vendorCollectionProducts.collectionId,
        storageKey: mediaAssets.storageKey,
        position: sql<number>`row_number() OVER (
          PARTITION BY ${vendorCollectionProducts.collectionId}
          ORDER BY ${vendorCollectionProducts.sortOrder} ASC
        )`.as('position'),
      })
      .from(vendorCollectionProducts)
      .innerJoin(products, eq(vendorCollectionProducts.productId, products.id))
      .innerJoin(productImages, eq(products.id, productImages.productId))
      .innerJoin(mediaAssets, eq(productImages.assetId, mediaAssets.id))
      .where(
        and(
          inArray(vendorCollectionProducts.collectionId, collectionIds),
          eq(productImages.sortOrder, 0),
          isNull(productImages.deletedAt),
          eq(mediaAssets.visibility, 'PUBLIC'),
          eq(mediaAssets.status, 'PUBLISHED'),
          isNull(mediaAssets.deletedAt),
        ),
      )
      .as('ranked');

    const rows = await tx
      .select({ collectionId: ranked.collectionId, storageKey: ranked.storageKey })
      .from(ranked)
      .where(lte(ranked.position, COLLECTION_PREVIEW_THUMBNAILS))
      .orderBy(asc(ranked.collectionId), asc(ranked.position));

    for (const row of rows) {
      const bucket = keysByCollection.get(row.collectionId) ?? [];
      bucket.push(row.storageKey);
      keysByCollection.set(row.collectionId, bucket);
    }

    return keysByCollection;
  }

  /** Lấy chi tiết bộ sưu tập kèm danh sách sản phẩm phân trang và các bộ sưu tập khác */
  async findCollectionDetail(
    vendorSlug: string,
    collectionSlug: string,
    page: number,
    limit: number,
    tx: Tx,
  ): Promise<{
    collection: typeof vendorCollections.$inferSelect;
    coverAsset: typeof mediaAssets.$inferSelect | null;
    vendor: typeof vendors.$inferSelect;
    productCount: number;
    productRows: {
      product: typeof products.$inferSelect;
      thumbnailAsset: typeof mediaAssets.$inferSelect | null;
      defaultVariant: typeof productVariants.$inferSelect;
      currentCertification: typeof productCertifications.$inferSelect;
      province: typeof provinces.$inferSelect | null;
      ratingAverage: number | null;
      ratingCount: number;
      soldCount: number;
    }[];
    productsTotal: number;
    otherCollections: {
      collection: typeof vendorCollections.$inferSelect;
      coverAsset: typeof mediaAssets.$inferSelect | null;
      productCount: number;
    }[];
  } | null> {
    const [found] = await tx
      .select({
        collection: vendorCollections,
        coverAsset: mediaAssets,
        vendor: vendors,
        productCount: sql<number>`(SELECT count(*)::int FROM public.vendor_collection_products vcp JOIN public.products p ON p.id = vcp.product_id WHERE vcp.collection_id = ${vendorCollections.id} AND public.catalog_product_is_public(p.id))`,
      })
      .from(vendorCollections)
      .innerJoin(vendors, eq(vendorCollections.vendorId, vendors.id))
      .leftJoin(mediaAssets, eq(vendorCollections.coverAssetId, mediaAssets.id))
      .where(
        and(
          eq(vendors.slug, vendorSlug),
          eq(vendorCollections.slug, collectionSlug),
          eq(vendors.isActive, true),
          eq(vendors.operationalStatus, 'READY_FOR_SALE'),
          isNull(vendors.deletedAt),
          eq(vendorCollections.isActive, true),
          isNull(vendorCollections.deletedAt),
        ),
      )
      .limit(1);

    if (!found) return null;

    const offset = (page - 1) * limit;
    const now = new Date();

    const productConditions = [
      eq(vendorCollectionProducts.collectionId, found.collection.id),
      eq(products.status, 'PUBLISHED'),
      isNull(products.deletedAt),
      eq(productVariants.isDefault, true),
      eq(productVariants.isActive, true),
      gt(productVariants.priceMinor, 0n),
      isNull(productVariants.deletedAt),
      eq(productCertifications.isCurrent, true),
      eq(productCertifications.status, 'VERIFIED'),
      isNull(productCertifications.deletedAt),
      lte(productCertifications.issuedAt, now),
      gt(productCertifications.expiresAt, now),
    ];

    const [prodTotalResult] = await tx
      .select({ val: count() })
      .from(vendorCollectionProducts)
      .innerJoin(products, eq(vendorCollectionProducts.productId, products.id))
      .innerJoin(productVariants, eq(products.id, productVariants.productId))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(and(...productConditions));

    const productsTotal = prodTotalResult?.val ?? 0;

    const prodRows = await tx
      .select({
        product: products,
        thumbnailAsset: this.coverAlias,
        defaultVariant: productVariants,
        currentCertification: productCertifications,
        province: provinces,
        ratingAverage: sql<
          number | null
        >`(SELECT round(avg(pr.rating)::numeric, 1)::float FROM public.products_reviews pr WHERE pr.product_id = ${products.id} AND pr.status = 'APPROVED' AND pr.deleted_at IS NULL)`,
        ratingCount: sql<number>`(SELECT count(*)::int FROM public.products_reviews pr WHERE pr.product_id = ${products.id} AND pr.status = 'APPROVED' AND pr.deleted_at IS NULL)`,
        soldCount: sql<number>`public.catalog_product_sold_count(${products.id})`,
      })
      .from(vendorCollectionProducts)
      .innerJoin(products, eq(vendorCollectionProducts.productId, products.id))
      .innerJoin(productVariants, eq(products.id, productVariants.productId))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .leftJoin(provinces, eq(products.originProvinceId, provinces.id))
      .leftJoin(
        productImages,
        and(eq(products.id, productImages.productId), eq(productImages.sortOrder, 0)),
      )
      .leftJoin(this.coverAlias, eq(productImages.assetId, this.coverAlias.id))
      .where(and(...productConditions))
      .orderBy(asc(vendorCollectionProducts.sortOrder), desc(products.publishedAt))
      .limit(limit)
      .offset(offset);

    const otherCols = await tx
      .select({
        collection: vendorCollections,
        coverAsset: mediaAssets,
        productCount: sql<number>`(SELECT count(*)::int FROM public.vendor_collection_products vcp JOIN public.products p ON p.id = vcp.product_id WHERE vcp.collection_id = ${vendorCollections.id} AND public.catalog_product_is_public(p.id))`,
      })
      .from(vendorCollections)
      .leftJoin(mediaAssets, eq(vendorCollections.coverAssetId, mediaAssets.id))
      .where(
        and(
          eq(vendorCollections.vendorId, found.vendor.id),
          ne(vendorCollections.id, found.collection.id),
          eq(vendorCollections.isActive, true),
          isNull(vendorCollections.deletedAt),
        ),
      )
      .orderBy(asc(vendorCollections.sortOrder))
      .limit(3);

    return {
      collection: found.collection,
      coverAsset: found.coverAsset,
      vendor: found.vendor,
      productCount: found.productCount,
      productRows: prodRows,
      productsTotal,
      otherCollections: otherCols,
    };
  }

  /** Lấy câu chuyện văn hóa OCOP đại diện của gian hàng */
  async findVendorStory(
    slug: string,
    tx: Tx,
  ): Promise<{
    story: typeof stories.$inferSelect | null;
    vendor: typeof vendors.$inferSelect;
    coverAsset: typeof mediaAssets.$inferSelect | null;
  } | null> {
    const [foundVendor] = await tx
      .select({ vendor: vendors })
      .from(vendors)
      .where(
        and(
          eq(vendors.slug, slug),
          eq(vendors.isActive, true),
          eq(vendors.operationalStatus, 'READY_FOR_SALE'),
          isNull(vendors.deletedAt),
        ),
      )
      .limit(1);

    if (!foundVendor) return null;

    const [storyRow] = await tx
      .select({
        story: stories,
        coverAsset: mediaAssets,
      })
      .from(stories)
      .leftJoin(mediaAssets, eq(stories.coverAssetId, mediaAssets.id))
      .where(
        and(
          eq(stories.vendorId, foundVendor.vendor.id),
          eq(stories.status, 'PUBLISHED'),
          isNull(stories.deletedAt),
        ),
      )
      .orderBy(desc(stories.isFeatured), desc(stories.publishedAt))
      .limit(1);

    return {
      story: storyRow?.story ?? null,
      vendor: foundVendor.vendor,
      coverAsset: storyRow?.coverAsset ?? null,
    };
  }

  async findCategoriesByVendorSlug(
    slug: string,
    tx: Tx,
  ): Promise<{ id: string; name: string; slug: string; productCount: number }[]> {
    const rows = await tx
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        productCount: count(products.id),
      })
      .from(categories)
      .innerJoin(products, eq(products.categoryId, categories.id))
      .innerJoin(vendors, eq(products.vendorId, vendors.id))
      .where(
        and(
          eq(vendors.slug, slug),
          eq(vendors.isActive, true),
          eq(vendors.operationalStatus, 'READY_FOR_SALE'),
          isNull(vendors.deletedAt),
          eq(products.status, 'PUBLISHED'),
          isNull(products.deletedAt),
          eq(categories.isActive, true),
          isNull(categories.deletedAt),
        ),
      )
      .groupBy(categories.id, categories.name, categories.slug, categories.sortOrder)
      .orderBy(asc(categories.sortOrder), asc(categories.name));

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      productCount: r.productCount,
    }));
  }
}
