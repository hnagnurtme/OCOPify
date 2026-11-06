import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, isNull, sql } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import { auditLogs } from '@/core/database/schema/audit-logs.js';
import { mediaAssets } from '@/core/database/schema/media-assets.js';
import { productImages } from '@/core/database/schema/product-images.js';
import { products } from '@/core/database/schema/products.js';

import type { MediaAssetEntity, ProductImageEntity } from './product.mapper.js';

export type ProductImageReviewStatus = 'PENDING' | 'PUBLISHED' | 'REJECTED';

export interface ProductImageWithAsset {
  image: ProductImageEntity;
  asset: MediaAssetEntity;
}

export interface ProductImageReviewRow extends ProductImageWithAsset {
  productId: string;
  productName: string;
  productSlug: string;
  vendorId: string;
  vendorName: string | null;
}

/** Persistence for the product photo flow of DR-0055 §2, shop side and platform side. */
@Injectable()
export class ProductImagesRepository {
  /** A live `product_images` row with its asset, or `null` when it is gone. */
  async findWithAsset(id: string, tx: Tx): Promise<ProductImageWithAsset | null> {
    const [row] = await tx
      .select({ image: productImages, asset: mediaAssets })
      .from(productImages)
      .innerJoin(mediaAssets, eq(productImages.assetId, mediaAssets.id))
      .where(and(eq(productImages.id, id), isNull(productImages.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  /** Every live photo of a product with its asset, cover first. */
  async listForProduct(productId: string, tx: Tx): Promise<ProductImageWithAsset[]> {
    return tx
      .select({ image: productImages, asset: mediaAssets })
      .from(productImages)
      .innerJoin(mediaAssets, eq(productImages.assetId, mediaAssets.id))
      .where(and(eq(productImages.productId, productId), isNull(productImages.deletedAt)))
      .orderBy(asc(productImages.sortOrder), asc(productImages.id));
  }

  /** An asset by id, whoever owns it; the caller decides what that means. */
  async findAsset(assetId: string, tx: Tx): Promise<MediaAssetEntity | null> {
    const [row] = await tx
      .select()
      .from(mediaAssets)
      .where(and(eq(mediaAssets.id, assetId), isNull(mediaAssets.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async insert(
    productId: string,
    assetId: string,
    altText: string | undefined,
    sortOrder: number,
    tx: Tx,
  ): Promise<ProductImageEntity> {
    const [created] = await tx
      .insert(productImages)
      .values({ productId, assetId, altText, sortOrder })
      .returning();
    if (!created) throw new Error('Không thể gắn ảnh vào sản phẩm');
    return created;
  }

  async softDelete(id: string, tx: Tx): Promise<void> {
    await tx
      .update(productImages)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(productImages.id, id), isNull(productImages.deletedAt)));
  }

  async setSortOrder(id: string, sortOrder: number, tx: Tx): Promise<void> {
    await tx
      .update(productImages)
      .set({ sortOrder, updatedAt: new Date() })
      .where(and(eq(productImages.id, id), isNull(productImages.deletedAt)));
  }

  /** `PENDING → PUBLISHED` or `PENDING → REJECTED`; `null` when the asset moved meanwhile. */
  async reviewAsset(
    assetId: string,
    status: 'PUBLISHED' | 'REJECTED',
    tx: Tx,
  ): Promise<MediaAssetEntity | null> {
    const [updated] = await tx
      .update(mediaAssets)
      .set({ status, updatedAt: new Date() })
      .where(
        and(
          eq(mediaAssets.id, assetId),
          eq(mediaAssets.status, 'PENDING'),
          isNull(mediaAssets.deletedAt),
        ),
      )
      .returning();
    return updated ?? null;
  }

  /** The platform's photo queue, newest first, with the product and shop each belongs to. */
  async findForReview(
    status: ProductImageReviewStatus,
    page: number,
    limit: number,
    tx: Tx,
  ): Promise<{ items: ProductImageReviewRow[]; total: number }> {
    const where = and(
      isNull(productImages.deletedAt),
      isNull(products.deletedAt),
      isNull(mediaAssets.deletedAt),
      eq(mediaAssets.status, status),
    );

    const [totalRow] = await tx
      .select({ val: count() })
      .from(productImages)
      .innerJoin(mediaAssets, eq(productImages.assetId, mediaAssets.id))
      .innerJoin(products, eq(productImages.productId, products.id))
      .where(where);

    const items = await tx
      .select({
        image: productImages,
        asset: mediaAssets,
        productId: products.id,
        productName: products.name,
        productSlug: products.slug,
        vendorId: products.vendorId,
        vendorName: sql<string | null>`(
          SELECT COALESCE(v.display_name, v.name)
          FROM public.vendors v
          WHERE v.id = ${products.vendorId}
          LIMIT 1
        )`,
      })
      .from(productImages)
      .innerJoin(mediaAssets, eq(productImages.assetId, mediaAssets.id))
      .innerJoin(products, eq(productImages.productId, products.id))
      .where(where)
      .orderBy(desc(productImages.createdAt), desc(productImages.id))
      .limit(limit)
      .offset((page - 1) * limit);

    return { items, total: totalRow?.val ?? 0 };
  }

  async audit(
    actorId: string,
    vendorId: string | null,
    imageId: string,
    action: string,
    tx: Tx,
  ): Promise<void> {
    await tx
      .insert(auditLogs)
      .values({ actorId, vendorId, resourceType: 'ProductImage', resourceId: imageId, action });
  }
}
