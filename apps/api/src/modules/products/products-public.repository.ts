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
  or,
  type SQL,
  sql,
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

import { type QueryProductsDto } from './dto/index.js';
import {
  type MediaAssetEntity,
  type ProductVariantEntity,
  type PublicProductRow,
} from './product.mapper.js';

/*
 * The two storefront figures of a card. `order_items` is closed to public mode,
 * so the units sold come from a SECURITY DEFINER function that returns only the
 * total (migration 0055); reviews are readable, and hidden ones never count.
 */
const SOLD_COUNT_SQL = sql<number>`public.catalog_product_sold_count(${products.id})`;

const RATING_AVERAGE_SQL = sql<number | null>`(
    SELECT round(avg(pr.rating)::numeric, 1)::float
    FROM public.products_reviews pr
    WHERE pr.product_id = ${products.id} AND pr.status = 'APPROVED' AND pr.deleted_at IS NULL
  )`;

const RATING_COUNT_SQL = sql<number>`(
    SELECT count(*)::int
    FROM public.products_reviews pr
    WHERE pr.product_id = ${products.id} AND pr.status = 'APPROVED' AND pr.deleted_at IS NULL
  )`;

@Injectable()
export class ProductsPublicRepository {
  async findPublicVariantsByIds(ids: string[], tx: Tx): Promise<ProductVariantEntity[]> {
    if (ids.length === 0) return [];
    return tx
      .select()
      .from(productVariants)
      .where(
        and(
          inArray(productVariants.id, ids),
          eq(productVariants.isActive, true),
          isNull(productVariants.deletedAt),
          gt(productVariants.priceMinor, 0n),
          sql`public.catalog_product_is_public(${productVariants.productId})`,
        ),
      );
  }

  async findPublicVendorBySlug(slug: string, tx: Tx): Promise<{ id: string } | null> {
    const [row] = await tx
      .select({ id: vendors.id })
      .from(vendors)
      .where(
        and(
          eq(vendors.slug, slug),
          eq(vendors.isActive, true),
          eq(vendors.operationalStatus, 'READY_FOR_SALE'),
          isNull(vendors.deletedAt),
        ),
      );
    return row ?? null;
  }

  /** Điều kiện SQL bất biến cho sản phẩm hiển thị công khai trên Storefront */
  private buildPublicEligibilityConditions(now: Date): SQL[] {
    return [
      sql`public.catalog_product_is_public(${products.id})`,
      eq(products.status, 'PUBLISHED'),
      isNull(products.deletedAt),
      eq(vendors.isActive, true),
      eq(vendors.operationalStatus, 'READY_FOR_SALE'),
      isNull(vendors.deletedAt),
      eq(categories.isActive, true),
      isNull(categories.deletedAt),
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
  }

  /**
   * Eligibility plus every storefront filter in `dto`. `omit` drops one filter
   * group so a facet can count its own values against all the *other* filters:
   * ticking 4 stars must not hide how many 3- and 5-star products there are.
   */
  private buildPublicFilterConditions(
    dto: QueryProductsDto,
    now: Date,
    omit?: 'stars' | 'provinces',
  ): SQL[] {
    const conditions = this.buildPublicEligibilityConditions(now);

    if (dto.search) {
      const trimmed = dto.search.trim();
      const searchPattern = `%${trimmed}%`;
      const words = trimmed.split(/\s+/).filter(Boolean);

      // Search full pattern or token-based matching across accented and unaccented text
      const fullPatternCondition = or(
        sql`unaccent(${products.name}) ILIKE unaccent(${searchPattern})`,
        sql`unaccent(${vendors.displayName}) ILIKE unaccent(${searchPattern})`,
        sql`unaccent(${provinces.name}) ILIKE unaccent(${searchPattern})`,
        sql`unaccent(${categories.name}) ILIKE unaccent(${searchPattern})`,
        ilike(products.slug, searchPattern),
      );

      if (words.length > 1) {
        const wordConditions = words.map((w) => {
          const wp = `%${w}%`;
          return or(
            sql`unaccent(${products.name}) ILIKE unaccent(${wp})`,
            sql`unaccent(${vendors.displayName}) ILIKE unaccent(${wp})`,
            sql`unaccent(${provinces.name}) ILIKE unaccent(${wp})`,
            sql`unaccent(${categories.name}) ILIKE unaccent(${wp})`,
            ilike(products.slug, wp),
          );
        });

        const multiWordCondition = and(...wordConditions);
        if (fullPatternCondition && multiWordCondition) {
          const combined = or(fullPatternCondition, multiWordCondition);
          if (combined) {
            conditions.push(combined);
          }
        } else if (fullPatternCondition) {
          conditions.push(fullPatternCondition);
        }
      } else if (fullPatternCondition) {
        conditions.push(fullPatternCondition);
      }
    }
    if (dto.categorySlug) {
      conditions.push(eq(categories.slug, dto.categorySlug));
    }
    if (dto.regionCode) {
      conditions.push(eq(regions.code, dto.regionCode));
    }
    if (omit !== 'provinces' && dto.provinceCodes && dto.provinceCodes.length > 0) {
      conditions.push(inArray(provinces.code, dto.provinceCodes));
    } else if (omit !== 'provinces' && dto.provinceCode) {
      conditions.push(eq(provinces.code, dto.provinceCode));
    }
    if (omit !== 'stars' && dto.ocopStarRatings && dto.ocopStarRatings.length > 0) {
      conditions.push(inArray(productCertifications.starRating, dto.ocopStarRatings));
    } else if (omit !== 'stars' && dto.ocopStarRating) {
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

    return conditions;
  }

  /**
   * Product counts per OCOP star rating and per origin province for the
   * storefront filter sidebar. Each group is counted with every other filter
   * applied and its own filter left out. Eligibility pins one default variant
   * and one current certification per product, so a joined row is a product.
   */
  async countPublicProductFacets(
    dto: QueryProductsDto,
    tx: Tx,
  ): Promise<{
    stars: { value: number; count: number }[];
    provinces: { code: string; count: number }[];
  }> {
    const now = new Date();

    const starRows = await tx
      .select({ value: productCertifications.starRating, count: count() })
      .from(products)
      .innerJoin(vendors, eq(products.vendorId, vendors.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .innerJoin(regions, eq(provinces.regionId, regions.id))
      .innerJoin(productVariants, eq(products.id, productVariants.productId))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(and(...this.buildPublicFilterConditions(dto, now, 'stars')))
      .groupBy(productCertifications.starRating);

    const provinceRows = await tx
      .select({ code: provinces.code, count: count() })
      .from(products)
      .innerJoin(vendors, eq(products.vendorId, vendors.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .innerJoin(regions, eq(provinces.regionId, regions.id))
      .innerJoin(productVariants, eq(products.id, productVariants.productId))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(and(...this.buildPublicFilterConditions(dto, now, 'provinces')))
      .groupBy(provinces.code);

    return { stars: starRows, provinces: provinceRows };
  }

  /** Lấy danh sách sản phẩm công khai với bộ lọc và phân trang */
  async findPublicProducts(
    dto: QueryProductsDto,
    tx: Tx,
    vendorSlug?: string,
    selectedProductIds?: string[],
  ): Promise<{ items: PublicProductRow[]; total: number }> {
    const conditions = this.buildPublicFilterConditions(dto, new Date());
    if (vendorSlug) conditions.push(eq(vendors.slug, vendorSlug));
    if (selectedProductIds) conditions.push(inArray(products.id, selectedProductIds));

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
    } else if (dto.sortBy === 'ocopRating') {
      primarySort = sortOrderFn(productCertifications.starRating);
    } else if (dto.sortBy === 'soldCount') {
      primarySort = sortOrderFn(SOLD_COUNT_SQL);
    } else if (dto.sortBy === 'ratingAverage') {
      // A product without a review ranks last either way.
      primarySort = sql`${sortOrderFn(RATING_AVERAGE_SQL)} NULLS LAST`;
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
        soldCount: SOLD_COUNT_SQL,
        ratingAverage: RATING_AVERAGE_SQL,
        ratingCount: RATING_COUNT_SQL,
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
        soldCount: SOLD_COUNT_SQL,
        ratingAverage: RATING_AVERAGE_SQL,
        ratingCount: RATING_COUNT_SQL,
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

    /* Hai con số đếm trên cùng một tập dòng, chỉ khác điều kiện năm sao, nên
       `FILTER` gộp được vào một câu. Hai câu rời nhau tốn hai lượt đi mạng —
       một transaction là một connection, `node-postgres` chạy chúng nối tiếp —
       và bắt Postgres chạy `catalog_product_is_public` hai lần trên mọi sản
       phẩm của gian hàng. */
    const [result] = await tx
      .select({
        publishedCount: count(),
        fiveStarCount: sql<number>`count(*) FILTER (WHERE ${eq(productCertifications.starRating, 5)})::int`,
      })
      .from(products)
      .innerJoin(vendors, eq(products.vendorId, vendors.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .innerJoin(provinces, eq(products.originProvinceId, provinces.id))
      .innerJoin(regions, eq(provinces.regionId, regions.id))
      .innerJoin(productVariants, eq(products.id, productVariants.productId))
      .innerJoin(productCertifications, eq(products.id, productCertifications.productId))
      .where(and(...baseConditions));

    return {
      publishedCount: result?.publishedCount ?? 0,
      fiveStarCount: result?.fiveStarCount ?? 0,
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
          eq(mediaAssets.status, 'PUBLISHED'),
          isNull(mediaAssets.deletedAt),
        ),
      )
      .orderBy(asc(productImages.sortOrder), asc(productImages.id));

    for (const r of rows) {
      if (!map.has(r.productId)) {
        map.set(r.productId, { asset: r.asset, altText: r.altText });
      }
    }

    return map;
  }
}
