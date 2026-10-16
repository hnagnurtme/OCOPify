import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, isNull, type SQL, sql } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { categories } from '@/core/database/schema/categories.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { productCertifications } from '@/core/database/schema/product-certifications.js';
import { productImages } from '@/core/database/schema/product-images.js';
import { productVariants } from '@/core/database/schema/product-variants.js';
import { products } from '@/core/database/schema/products.js';
import { provinces } from '@/core/database/schema/provinces.js';
import { vendors } from '@/core/database/schema/vendors.js';
import { ResourceNotFoundError } from '@/core/errors/app.error.js';

import {
  type CreateProductCertificationDto,
  type CreateProductDto,
  type CreateProductVariantDto,
  type QueryAdminProductsDto,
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
} from './product.mapper.js';

@Injectable()
export class ProductsRepository {
  async auditMutation(actorId: string, resourceId: string, action: string, tx: Tx): Promise<void> {
    await tx.insert(auditLogs).values({ actorId, resourceId, resourceType: 'Product', action });
  }
  async validateReferences(
    vendorId: string,
    categoryId: string,
    provinceId: string,
    tx: Tx,
  ): Promise<void> {
    const [vendor] = await tx
      .select({ id: vendors.id })
      .from(vendors)
      .where(and(eq(vendors.id, vendorId), isNull(vendors.deletedAt)))
      .for('share');
    if (!vendor) throw new ResourceNotFoundError('Vendor', vendorId);
    const [category] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.id, categoryId), isNull(categories.deletedAt)))
      .for('share');
    if (!category) throw new ResourceNotFoundError('Category', categoryId);
    const [province] = await tx
      .select({ id: provinces.id })
      .from(provinces)
      .where(eq(provinces.id, provinceId));
    if (!province) throw new ResourceNotFoundError('Province', provinceId);
  }

  async auditCertification(
    actorId: string,
    certification: ProductCertificationEntity,
    action: string,
    tx: Tx,
  ): Promise<void> {
    await tx.insert(auditLogs).values({
      actorId,
      vendorId: certification.vendorId,
      action,
      resourceType: 'ProductCertification',
      resourceId: certification.id,
      afterState: { status: certification.status, isCurrent: certification.isCurrent },
    });
  }

  async isPubliclyEligible(id: string, tx: Tx): Promise<boolean> {
    const result = await tx.execute<{ eligible: boolean }>(
      sql`SELECT public.catalog_product_is_public(${id}::uuid) AS eligible`,
    );
    return result.rows[0]?.eligible === true;
  }

  async lockProduct(id: string, tx: Tx): Promise<void> {
    await tx.select({ id: products.id }).from(products).where(eq(products.id, id)).for('update');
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
      .orderBy(asc(productImages.sortOrder), asc(productImages.id));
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
    if (dto.vendorSlug) {
      conditions.push(
        sql`EXISTS(SELECT 1 FROM public.vendors v WHERE v.id = ${products.vendorId} AND v.slug = ${dto.vendorSlug})`,
      );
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
    await this.lockProduct(productId, tx);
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
        stockQuantity: dto.stockQuantity,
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
    const initial = await this.findVariantById(id, tx);
    if (!initial) return null;
    await this.lockProduct(initial.productId, tx);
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
        ...(dto.stockQuantity !== undefined && { stockQuantity: dto.stockQuantity }),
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
        isCurrent: false,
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

    const [updated] = await tx
      .update(productCertifications)
      .set({
        ...(dto.certificateNumber !== undefined && {
          certificateNumber: dto.certificateNumber,
        }),
        ...(dto.issuingAuthority !== undefined && {
          issuingAuthority: dto.issuingAuthority,
        }),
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
        ...(status === 'VERIFIED' && { verifiedByUserId: userId, verifiedAt: new Date() }),
        isCurrent: status === 'VERIFIED',
        updatedAt: new Date(),
      })
      .where(and(eq(productCertifications.id, id), isNull(productCertifications.deletedAt)))
      .returning();
    return updated ?? null;
  }
}
