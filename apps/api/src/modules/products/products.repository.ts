import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  type SQL,
} from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { categories } from '@/core/database/schema/categories.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { productCertifications } from '@/core/database/schema/product-certifications.js';
import { productImages } from '@/core/database/schema/product-images.js';
import { productVariants } from '@/core/database/schema/product-variants.js';
import { products } from '@/core/database/schema/products.js';
import { provinces } from '@/core/database/schema/provinces.js';
import { regions } from '@/core/database/schema/regions.js';
import { vendors } from '@/core/database/schema/vendors.js';

import {
  type CreateProductCertificationDto,
  type CreateProductDto,
  type CreateProductVariantDto,
  type QueryAdminProductsDto,
  type QueryProductsDto,
  type UpdateProductCertificationDto,
  type UpdateProductDto,
  type UpdateProductVariantDto,
} from './dto/index.js';
import {
  type MediaAssetEntity,
  type ProductCertificationEntity,
  type ProductEntity,
  type ProductImageEntity,
  type ProductVariantEntity,
  type PublicProductRow,
} from './product.mapper.js';

@Injectable()
export class ProductsRepository {
  /** Điều kiện SQL bất biến cho sản phẩm hiển thị công khai trên Storefront */
  private buildPublicEligibilityConditions(now: Date): SQL[] {
    return [
      eq(products.status, 'PUBLISHED'),
      isNull(products.deletedAt),
      eq(vendors.isActive, true),
      eq(vendors.operationalStatus, 'READY_FOR_SALE'),
      isNull(vendors.deletedAt),
      eq(categories.isActive, true),
      isNull(categories.deletedAt),
      eq(productVariants.isDefault, true),
      eq(productVariants.isActive, true),
      isNull(productVariants.deletedAt),
      eq(productCertifications.isCurrent, true),
      eq(productCertifications.status, 'VERIFIED'),
      isNull(productCertifications.deletedAt),
      lte(productCertifications.issuedAt, now),
      gt(productCertifications.expiresAt, now),
    ];
  }

  /** Lấy danh sách sản phẩm công khai với bộ lọc và phân trang */
  async findPublicProducts(
    dto: QueryProductsDto,
    tx: Tx,
  ): Promise<{ items: PublicProductRow[]; total: number }> {
    const now = new Date();
    const conditions = this.buildPublicEligibilityConditions(now);

    if (dto.search) {
      conditions.push(ilike(products.name, `%${dto.search}%`));
    }
    if (dto.categorySlug) {
      conditions.push(eq(categories.slug, dto.categorySlug));
    }
    if (dto.regionCode) {
      conditions.push(eq(regions.code, dto.regionCode));
    }
    if (dto.provinceCode) {
      conditions.push(eq(provinces.code, dto.provinceCode));
    }
    if (dto.ocopStarRating) {
      conditions.push(eq(productCertifications.starRating, dto.ocopStarRating));
    }
    if (dto.isFeatured !== undefined) {
      conditions.push(eq(products.isFeatured, dto.isFeatured));
    }
    if (dto.minPriceMinor !== undefined) {
      conditions.push(gte(productVariants.priceMinor, BigInt(dto.minPriceMinor)));
    }
    if (dto.maxPriceMinor !== undefined) {
      conditions.push(lte(productVariants.priceMinor, BigInt(dto.maxPriceMinor)));
    }

    const whereClause = and(...conditions);

    const [totalResult] = await tx
      .select({ val: count() })
      .from(products)
      .innerJoin(vendors, eq(products.vendorId, vendors.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .innerJoin(regions, eq(provinces.regionId, regions.id))
      .innerJoin(productVariants, eq(products.id, productVariants.productId))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(whereClause);

    const total = totalResult?.val ?? 0;

    const sortOrderFn = dto.sortOrder === 'asc' ? asc : desc;
    let primarySort = desc(products.publishedAt);
    if (dto.sortBy === 'price') {
      primarySort = sortOrderFn(productVariants.priceMinor);
    } else if (dto.sortBy === 'featuredOrder') {
      primarySort = sortOrderFn(products.featuredSortOrder);
    } else {
      primarySort = sortOrderFn(products.publishedAt);
    }

    const offset = (dto.page - 1) * dto.limit;

    const rows = await tx
      .select({
        product: products,
        vendor: vendors,
        category: categories,
        province: provinces,
        region: regions,
        defaultVariant: productVariants,
        currentCertification: productCertifications,
      })
      .from(products)
      .innerJoin(vendors, eq(products.vendorId, vendors.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .innerJoin(regions, eq(provinces.regionId, regions.id))
      .innerJoin(productVariants, eq(products.id, productVariants.productId))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(whereClause)
      .orderBy(primarySort, asc(products.id))
      .limit(dto.limit)
      .offset(offset);

    if (rows.length === 0) {
      return { items: [], total };
    }

    const productIds = rows.map((r) => r.product.id);
    const thumbnails = await this.findThumbnailsByProductIds(productIds, tx);

    const items: PublicProductRow[] = rows.map((r) => {
      const thumb = thumbnails.get(r.product.id);
      return {
        ...r,
        thumbnailAsset: thumb?.asset ?? null,
        thumbnailAltText: thumb?.altText ?? null,
      };
    });

    return { items, total };
  }

  /** Lấy chi tiết sản phẩm công khai theo Slug */
  async findPublicBySlug(slug: string, tx: Tx): Promise<PublicProductRow | null> {
    const now = new Date();
    const conditions = [...this.buildPublicEligibilityConditions(now), eq(products.slug, slug)];

    const [row] = await tx
      .select({
        product: products,
        vendor: vendors,
        category: categories,
        province: provinces,
        region: regions,
        defaultVariant: productVariants,
        currentCertification: productCertifications,
      })
      .from(products)
      .innerJoin(vendors, eq(products.vendorId, vendors.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .innerJoin(regions, eq(provinces.regionId, regions.id))
      .innerJoin(productVariants, eq(products.id, productVariants.productId))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(and(...conditions))
      .limit(1);

    if (!row) return null;

    const thumbnails = await this.findThumbnailsByProductIds([row.product.id], tx);
    const thumb = thumbnails.get(row.product.id);

    return {
      ...row,
      thumbnailAsset: thumb?.asset ?? null,
      thumbnailAltText: thumb?.altText ?? null,
    };
  }

  /** Đếm số sản phẩm đang mở bán thật của một Vendor */
  async countLiveProductsByVendor(
    vendorId: string,
    tx: Tx,
  ): Promise<{ publishedCount: number; fiveStarCount: number }> {
    const now = new Date();
    const baseConditions = this.buildPublicEligibilityConditions(now);
    baseConditions.push(eq(products.vendorId, vendorId));

    const [pubResult] = await tx
      .select({ val: count() })
      .from(products)
      .innerJoin(vendors, eq(products.vendorId, vendors.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .innerJoin(regions, eq(provinces.regionId, regions.id))
      .innerJoin(productVariants, eq(products.id, productVariants.productId))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(and(...baseConditions));

    const [fiveStarResult] = await tx
      .select({ val: count() })
      .from(products)
      .innerJoin(vendors, eq(products.vendorId, vendors.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .innerJoin(regions, eq(provinces.regionId, regions.id))
      .innerJoin(productVariants, eq(products.id, productVariants.productId))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(and(...baseConditions, eq(productCertifications.starRating, 5)));

    return {
      publishedCount: pubResult?.val ?? 0,
      fiveStarCount: fiveStarResult?.val ?? 0,
    };
  }

  /** Lấy thumbnail đại diện cho một danh sách ID sản phẩm */
  async findThumbnailsByProductIds(
    productIds: string[],
    tx: Tx,
  ): Promise<Map<string, { asset: MediaAssetEntity; altText: string | null }>> {
    const map = new Map<string, { asset: MediaAssetEntity; altText: string | null }>();
    if (productIds.length === 0) return map;

    const rows = await tx
      .select({
        productId: productImages.productId,
        altText: productImages.altText,
        asset: mediaAssets,
      })
      .from(productImages)
      .innerJoin(mediaAssets, eq(productImages.assetId, mediaAssets.id))
      .where(
        and(
          inArray(productImages.productId, productIds),
          isNull(productImages.deletedAt),
          eq(mediaAssets.visibility, 'PUBLIC'),
          isNull(mediaAssets.deletedAt),
        ),
      )
      .orderBy(asc(productImages.sortOrder), asc(productImages.createdAt));

    for (const r of rows) {
      if (!map.has(r.productId)) {
        map.set(r.productId, { asset: r.asset, altText: r.altText });
      }
    }

    return map;
  }

  /** Lấy toàn bộ album ảnh hợp lệ của một sản phẩm */
  async findImagesByProductId(
    productId: string,
    tx: Tx,
  ): Promise<{ entity: ProductImageEntity; asset: MediaAssetEntity | null }[]> {
    return tx
      .select({
        entity: productImages,
        asset: mediaAssets,
      })
      .from(productImages)
      .leftJoin(mediaAssets, eq(productImages.assetId, mediaAssets.id))
      .where(and(eq(productImages.productId, productId), isNull(productImages.deletedAt)))
      .orderBy(asc(productImages.sortOrder), asc(productImages.createdAt));
  }

  /** Lấy danh sách biến thể của sản phẩm */
  async findVariantsByProductId(
    productId: string,
    tx: Tx,
    onlyActive = false,
  ): Promise<ProductVariantEntity[]> {
    const conditions = [
      eq(productVariants.productId, productId),
      isNull(productVariants.deletedAt),
    ];
    if (onlyActive) {
      conditions.push(eq(productVariants.isActive, true));
    }

    return tx
      .select()
      .from(productVariants)
      .where(and(...conditions))
      .orderBy(desc(productVariants.isDefault), asc(productVariants.name));
  }

  /** Lấy danh sách chứng nhận của sản phẩm */
  async findCertificationsByProductId(
    productId: string,
    tx: Tx,
  ): Promise<ProductCertificationEntity[]> {
    return tx
      .select()
      .from(productCertifications)
      .where(
        and(
          eq(productCertifications.productId, productId),
          isNull(productCertifications.deletedAt),
        ),
      )
      .orderBy(desc(productCertifications.isCurrent), desc(productCertifications.createdAt));
  }

  /** Tra cứu Product Entity theo ID */
  async findById(id: string, tx: Tx): Promise<ProductEntity | null> {
    const [row] = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, id), isNull(products.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Tra cứu Product Entity theo Slug */
  async findBySlug(slug: string, tx: Tx): Promise<ProductEntity | null> {
    const [row] = await tx
      .select()
      .from(products)
      .where(and(eq(products.slug, slug), isNull(products.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Admin tra cứu danh sách sản phẩm */
  async findAllForAdmin(
    dto: QueryAdminProductsDto,
    tx: Tx,
  ): Promise<{ items: ProductEntity[]; total: number }> {
    const conditions: (SQL | undefined)[] = [isNull(products.deletedAt)];

    if (dto.search) {
      conditions.push(ilike(products.name, `%${dto.search}%`));
    }
    if (dto.vendorId) {
      conditions.push(eq(products.vendorId, dto.vendorId));
    }
    if (dto.categoryId) {
      conditions.push(eq(products.categoryId, dto.categoryId));
    }
    if (dto.status) {
      conditions.push(eq(products.status, dto.status));
    }
    if (dto.isFeatured !== undefined) {
      conditions.push(eq(products.isFeatured, dto.isFeatured));
    }

    const whereClause = and(...conditions);

    const [totalResult] = await tx.select({ val: count() }).from(products).where(whereClause);
    const total = totalResult?.val ?? 0;

    const offset = (dto.page - 1) * dto.limit;
    const items = await tx
      .select()
      .from(products)
      .where(whereClause)
      .orderBy(desc(products.createdAt))
      .limit(dto.limit)
      .offset(offset);

    return { items, total };
  }

  /** Tạo sản phẩm mới (DRAFT) */
  async createProduct(vendorId: string, dto: CreateProductDto, tx: Tx): Promise<ProductEntity> {
    const [created] = await tx
      .insert(products)
      .values({
        vendorId,
        categoryId: dto.categoryId,
        originProvinceId: dto.originProvinceId,
        name: dto.name,
        slug: dto.slug,
        summary: dto.summary,
        description: dto.description,
        status: 'DRAFT',
      })
      .returning();
    if (!created) {
      throw new Error('Không thể tạo sản phẩm');
    }
    return created;
  }

  /** Cập nhật thông tin cơ bản sản phẩm */
  async updateProduct(id: string, dto: UpdateProductDto, tx: Tx): Promise<ProductEntity | null> {
    const [updated] = await tx
      .update(products)
      .set({
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.slug !== undefined && { slug: dto.slug }),
        ...(dto.summary !== undefined && { summary: dto.summary }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
        ...(dto.originProvinceId !== undefined && { originProvinceId: dto.originProvinceId }),
        ...(dto.isFeatured !== undefined && { isFeatured: dto.isFeatured }),
        ...(dto.featuredSortOrder !== undefined && { featuredSortOrder: dto.featuredSortOrder }),
        updatedAt: new Date(),
      })
      .where(and(eq(products.id, id), isNull(products.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /** Lưu kho / Xóa mềm sản phẩm (ARCHIVED) */
  async archiveProduct(id: string, tx: Tx): Promise<void> {
    await tx
      .update(products)
      .set({
        status: 'ARCHIVED',
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(products.id, id));
  }

  /** Cập nhật trạng thái xuất bản sản phẩm */
  async setPublicationStatus(
    id: string,
    status: 'PUBLISHED' | 'DRAFT',
    publishedAt: Date | null,
    tx: Tx,
  ): Promise<void> {
    await tx
      .update(products)
      .set({
        status,
        publishedAt,
        updatedAt: new Date(),
      })
      .where(eq(products.id, id));
  }

  /** Tạo biến thể mới cho sản phẩm */
  async createVariant(
    productId: string,
    vendorId: string,
    dto: CreateProductVariantDto,
    tx: Tx,
  ): Promise<ProductVariantEntity> {
    if (dto.isDefault) {
      await this.unsetDefaultVariants(productId, tx);
    }
    const [created] = await tx
      .insert(productVariants)
      .values({
        productId,
        vendorId,
        sku: dto.sku,
        name: dto.name,
        priceMinor: BigInt(dto.priceMinor),
        currencyCode: 'VND',
        isDefault: dto.isDefault,
        isActive: dto.isActive,
      })
      .returning();
    if (!created) {
      throw new Error('Không thể tạo biến thể');
    }
    return created;
  }

  /** Gỡ cờ mặc định của các biến thể khác */
  async unsetDefaultVariants(productId: string, tx: Tx): Promise<void> {
    await tx
      .update(productVariants)
      .set({ isDefault: false, updatedAt: new Date() })
      .where(and(eq(productVariants.productId, productId), eq(productVariants.isDefault, true)));
  }

  /** Cập nhật biến thể sản phẩm */
  async updateVariant(
    id: string,
    dto: UpdateProductVariantDto,
    tx: Tx,
  ): Promise<ProductVariantEntity | null> {
    const current = await this.findVariantById(id, tx);
    if (!current) return null;

    if (dto.isDefault) {
      await this.unsetDefaultVariants(current.productId, tx);
    }

    const [updated] = await tx
      .update(productVariants)
      .set({
        ...(dto.sku !== undefined && { sku: dto.sku }),
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.priceMinor !== undefined && { priceMinor: BigInt(dto.priceMinor) }),
        ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        updatedAt: new Date(),
      })
      .where(and(eq(productVariants.id, id), isNull(productVariants.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /** Tra cứu biến thể theo ID */
  async findVariantById(id: string, tx: Tx): Promise<ProductVariantEntity | null> {
    const [row] = await tx
      .select()
      .from(productVariants)
      .where(and(eq(productVariants.id, id), isNull(productVariants.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Xóa mềm biến thể */
  async archiveVariant(id: string, tx: Tx): Promise<void> {
    await tx
      .update(productVariants)
      .set({
        isActive: false,
        isDefault: false,
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(productVariants.id, id));
  }

  /** Thay thế toàn bộ album ảnh của sản phẩm */
  async replaceImages(
    productId: string,
    images: { assetId: string; altText?: string | undefined; sortOrder: number }[],
    tx: Tx,
  ): Promise<void> {
    await tx
      .update(productImages)
      .set({ deletedAt: new Date() })
      .where(and(eq(productImages.productId, productId), isNull(productImages.deletedAt)));

    if (images.length > 0) {
      await tx.insert(productImages).values(
        images.map((img) => ({
          productId,
          assetId: img.assetId,
          altText: img.altText,
          sortOrder: img.sortOrder,
        })),
      );
    }
  }

  /** Khai báo chứng nhận OCOP */
  async createCertification(
    productId: string,
    vendorId: string,
    dto: CreateProductCertificationDto,
    tx: Tx,
  ): Promise<ProductCertificationEntity> {
    if (dto.isCurrent) {
      await this.unsetCurrentCertifications(productId, tx);
    }
    const [created] = await tx
      .insert(productCertifications)
      .values({
        productId,
        vendorId,
        starRating: dto.starRating,
        certificateNumber: dto.certificateNumber,
        issuingAuthority: dto.issuingAuthority,
        issuedAt: dto.issuedAt,
        expiresAt: dto.expiresAt,
        documentAssetId: dto.documentAssetId,
        isCurrent: dto.isCurrent,
        status: 'PENDING',
      })
      .returning();
    if (!created) {
      throw new Error('Không thể tạo chứng nhận');
    }
    return created;
  }

  /** Gỡ cờ chứng nhận hiện hành của các chứng nhận khác */
  async unsetCurrentCertifications(productId: string, tx: Tx): Promise<void> {
    await tx
      .update(productCertifications)
      .set({ isCurrent: false, updatedAt: new Date() })
      .where(
        and(
          eq(productCertifications.productId, productId),
          eq(productCertifications.isCurrent, true),
        ),
      );
  }

  /** Tra cứu chứng nhận theo ID */
  async findCertificationById(id: string, tx: Tx): Promise<ProductCertificationEntity | null> {
    const [row] = await tx
      .select()
      .from(productCertifications)
      .where(and(eq(productCertifications.id, id), isNull(productCertifications.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Cập nhật chứng nhận (khi ở trạng thái PENDING) */
  async updateCertification(
    id: string,
    dto: UpdateProductCertificationDto,
    tx: Tx,
  ): Promise<ProductCertificationEntity | null> {
    const current = await this.findCertificationById(id, tx);
    if (!current) return null;

    if (dto.isCurrent) {
      await this.unsetCurrentCertifications(current.productId, tx);
    }

    const [updated] = await tx
      .update(productCertifications)
      .set({
        ...(dto.certificateNumber !== undefined && {
          certificateNumber: dto.certificateNumber,
        }),
        ...(dto.issuingAuthority !== undefined && {
          issuingAuthority: dto.issuingAuthority,
        }),
        ...(dto.isCurrent !== undefined && { isCurrent: dto.isCurrent }),
        updatedAt: new Date(),
      })
      .where(and(eq(productCertifications.id, id), isNull(productCertifications.deletedAt)))
      .returning();
    return updated ?? null;
  }

  /** Duyệt thẩm định chứng nhận */
  async setCertificationVerification(
    id: string,
    status: 'VERIFIED' | 'REVOKED',
    userId: string,
    tx: Tx,
  ): Promise<ProductCertificationEntity | null> {
    const [updated] = await tx
      .update(productCertifications)
      .set({
        status,
        verifiedByUserId: userId,
        verifiedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(productCertifications.id, id), isNull(productCertifications.deletedAt)))
      .returning();
    return updated ?? null;
  }
}
