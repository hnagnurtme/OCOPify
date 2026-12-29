import type { z } from 'zod';

import { type categories } from '@/core/database/schema/categories.js';
import { type mediaAssets } from '@/core/database/schema/media-assets.js';
import { type productCertifications } from '@/core/database/schema/product-certifications.js';
import { type productImages } from '@/core/database/schema/product-images.js';
import { type productVariants } from '@/core/database/schema/product-variants.js';
import { type products } from '@/core/database/schema/products.js';
import { type provinces } from '@/core/database/schema/provinces.js';
import { type regions } from '@/core/database/schema/regions.js';
import { type vendors } from '@/core/database/schema/vendors.js';

import type {
  PublicImageSchema,
  LocationSummarySchema,
  VendorSummarySchema,
  ProductCardSchema,
  ProductVariantSummarySchema,
  PublicCertificationSchema,
  CategorySummarySchema,
  ProductDetailSchema,
  AdminProductVariantSchema,
  AdminProductImageSchema,
  AdminProductImageReviewItemSchema,
  AdminProductCertificationSchema,
  AdminProductDetailSchema,
  AdminProductSummarySchema,
  VendorProductCertificationSchema,
  VendorProductCertificationStatsSchema,
  VendorProductSummarySchema,
  ProductRejectionSchema,
} from './products.response.js';

export type ProductEntity = typeof products.$inferSelect;
export type ProductVariantEntity = typeof productVariants.$inferSelect;
export type ProductImageEntity = typeof productImages.$inferSelect;
export type ProductCertificationEntity = typeof productCertifications.$inferSelect;
export type VendorEntity = typeof vendors.$inferSelect;
export type CategoryEntity = typeof categories.$inferSelect;
export type ProvinceEntity = typeof provinces.$inferSelect;
export type RegionEntity = typeof regions.$inferSelect;
export type MediaAssetEntity = typeof mediaAssets.$inferSelect;

export type PublicImage = z.infer<typeof PublicImageSchema>;

export type LocationSummary = z.infer<typeof LocationSummarySchema>;

export type VendorSummary = z.infer<typeof VendorSummarySchema>;

export type ProductCard = z.infer<typeof ProductCardSchema>;

export type ProductVariantSummary = z.infer<typeof ProductVariantSummarySchema>;

export type PublicCertification = z.infer<typeof PublicCertificationSchema>;

export type CategorySummary = z.infer<typeof CategorySummarySchema>;

export type ProductDetail = z.infer<typeof ProductDetailSchema>;

export type AdminProductVariant = z.infer<typeof AdminProductVariantSchema>;

export type AdminProductImage = z.infer<typeof AdminProductImageSchema>;

export type AdminProductImageReviewItem = z.infer<typeof AdminProductImageReviewItemSchema>;

export type AdminProductCertification = z.infer<typeof AdminProductCertificationSchema>;

export type AdminProductDetail = z.infer<typeof AdminProductDetailSchema>;

export type ProductRejection = z.infer<typeof ProductRejectionSchema>;

/**
 * The refusal as the wire carries it. `ck_products_rejection_consistency`
 * keeps the codes and the date set together, so either both are present or
 * the product carries no refusal.
 */
export function toProductRejection(product: ProductEntity): ProductRejection {
  if (product.rejectionReasonCodes === null || product.rejectedAt === null) return null;
  return {
    reasonCodes: product.rejectionReasonCodes,
    note: product.rejectionNote,
    rejectedAt: product.rejectedAt.toISOString(),
  };
}

export interface PublicProductRow {
  product: ProductEntity;
  vendor: VendorEntity;
  category: CategoryEntity;
  province: ProvinceEntity;
  region: RegionEntity;
  defaultVariant: ProductVariantEntity;
  currentCertification: ProductCertificationEntity;
  thumbnailAsset: MediaAssetEntity | null;
  thumbnailAltText: string | null;
  /** Units in delivered sub-orders that were not refunded. */
  soldCount: number;
  /** `null` until the first visible review. */
  ratingAverage: number | null;
  ratingCount: number;
}

/**
 * One row of the vendor catalogue list as the repository reads it. The three
 * aggregate columns arrive as strings because Postgres returns `sum()` and
 * `min()` over `bigint`/`integer` as text; converting them is the mapper's job,
 * not the caller's.
 */
export interface VendorProductRow {
  product: ProductEntity;
  availableStock: string;
  minPriceMinor: string | null;
  variantCount: string;
  currentStarRating: number | null;
  currentCertificationExpiresAt: Date | null;
}

/**
 * One row of the platform's review queue as the repository reads it (DR-0016).
 *
 * The aggregates come back as strings for the same reason as
 * `VendorProductRow`: Postgres renders `sum()` and `min()` over
 * `bigint`/`integer` as text.
 */
export interface AdminProductRow {
  product: ProductEntity;
  vendorName: string | null;
  categoryName: string | null;
  availableStock: string;
  minPriceMinor: string | null;
  currentStarRating: number | null;
  /** The default variant's packaging (Figma "Quy cách" / "Kích thước"). */
  packagingSpec: string | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  /** Newest `VENDOR_PRODUCT_SUBMITTED` audit entry; DR-0042 §2 "Ngày đăng". */
  submittedAt: Date | null;
}

/** The three counters above the table (plan/02-vendor-catalog.md §5.1). */
export interface VendorCatalogStats {
  sellingSkuCount: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface VendorCertificationRow {
  certification: ProductCertificationEntity;
  productName: string;
  productSlug: string;
  variantCount: number;
}

export function buildPublicImage(
  asset: MediaAssetEntity | null,
  publicUrl?: string,
  altText = '',
): PublicImage | null {
  if (!asset || !publicUrl) return null;
  return {
    url: publicUrl,
    altText,
    width: asset.width,
    height: asset.height,
  };
}

export function toProductCard(row: PublicProductRow, thumbnailUrl?: string): ProductCard {
  const origin: LocationSummary = {
    provinceCode: row.province.code,
    provinceName: row.province.name,
    regionCode: row.region.code,
    regionName: row.region.name,
  };

  const vendor: VendorSummary = {
    id: row.vendor.id,
    slug: row.vendor.slug,
    displayName: row.vendor.displayName ?? row.vendor.name,
  };

  const tags: string[] = [];
  if (Array.isArray(row.product.specifications)) {
    for (const spec of row.product.specifications) {
      if (
        typeof spec.value === 'string' &&
        spec.value.trim().length > 0 &&
        (spec.key.toLowerCase().includes('cert') ||
          spec.key.toLowerCase().includes('standard') ||
          spec.key.toLowerCase().includes('process') ||
          spec.label.toLowerCase().includes('chứng nhận') ||
          spec.label.toLowerCase().includes('tiêu chuẩn') ||
          spec.label.toLowerCase().includes('chế biến') ||
          /vietgap|globalgap|organic|hữu cơ|sấy lạnh|sấy thăng hoa|pgi|chỉ dẫn địa lý|qr/i.test(
            spec.value,
          ))
      ) {
        tags.push(spec.value.trim());
      }
    }
  }
  if (row.defaultVariant.packagingSpec && tags.length < 3) {
    tags.push(row.defaultVariant.packagingSpec.trim());
  }

  return {
    id: row.product.id,
    slug: row.product.slug,
    name: row.product.name,
    summary: row.product.summary ?? '',
    thumbnail: buildPublicImage(
      row.thumbnailAsset,
      thumbnailUrl,
      row.thumbnailAltText ?? row.product.name,
    ),
    origin,
    vendor,
    ocopStarRating: row.currentCertification.starRating as 3 | 4 | 5,
    defaultVariantId: row.defaultVariant.id,
    defaultVariantName: row.defaultVariant.name,
    priceMinor: Number(row.defaultVariant.priceMinor),
    originalPriceMinor: null,
    currencyCode: row.defaultVariant.currencyCode,
    soldCount: row.soldCount,
    ratingAverage: row.ratingAverage,
    ratingCount: row.ratingCount,
    tags: tags.length > 0 ? tags.slice(0, 3) : undefined,
  };
}

export function toProductDetail(
  row: PublicProductRow,
  thumbnailUrl: string | undefined,
  images: PublicImage[],
  variants: ProductVariantEntity[],
  certification: ProductCertificationEntity,
  documentUrl?: string,
  ratingSummary?: { averageRating: number; totalReviews: number },
): ProductDetail {
  const baseCard = toProductCard(row, thumbnailUrl);

  const category: CategorySummary = {
    id: row.category.id,
    slug: row.category.slug,
    name: row.category.name,
    parentId: row.category.parentId,
  };

  const variantSummaries: ProductVariantSummary[] = variants.map((v) => ({
    id: v.id,
    sku: v.sku,
    name: v.name,
    priceMinor: Number(v.priceMinor),
    originalPriceMinor: null,
    stockQuantity: v.stockQuantity,
    currencyCode: v.currencyCode,
    isDefault: v.isDefault,
  }));

  const publicCert: PublicCertification = {
    starRating: certification.starRating as 3 | 4 | 5,
    certificateNumber: certification.certificateNumber,
    issuingAuthority: certification.issuingAuthority,
    issuedAt: certification.issuedAt.toISOString(),
    expiresAt: certification.expiresAt.toISOString(),
    documentUrl: documentUrl ?? null,
  };

  return {
    ...baseCard,
    ratingAverage: ratingSummary
      ? ratingSummary.totalReviews > 0
        ? ratingSummary.averageRating
        : null
      : baseCard.ratingAverage,
    ratingCount: ratingSummary ? ratingSummary.totalReviews : baseCard.ratingCount,
    description: row.product.description ?? '',
    category,
    images,
    variants: variantSummaries,
    certification: publicCert,
  };
}

export function toAdminProductVariant(variant: ProductVariantEntity): AdminProductVariant {
  return {
    id: variant.id,
    sku: variant.sku,
    name: variant.name,
    priceMinor: Number(variant.priceMinor),
    stockQuantity: variant.stockQuantity,
    currencyCode: variant.currencyCode,
    isDefault: variant.isDefault,
    isActive: variant.isActive,
    netWeightGrams: variant.netWeightGrams,
    grossWeightGrams: variant.grossWeightGrams,
    lengthCm: variant.lengthCm,
    widthCm: variant.widthCm,
    heightCm: variant.heightCm,
    shelfLifeDays: variant.shelfLifeDays,
    packagingSpec: variant.packagingSpec,
    createdAt: variant.createdAt.toISOString(),
    updatedAt: variant.updatedAt.toISOString(),
  };
}

/** One row of the platform's photo queue. `url` is absent for a refused photo, whose file is gone. */
export function toAdminProductImageReviewItem(
  row: {
    image: ProductImageEntity;
    asset: MediaAssetEntity;
    productId: string;
    productName: string;
    productSlug: string;
    vendorId: string;
    vendorName: string | null;
  },
  url: string | undefined,
): AdminProductImageReviewItem {
  return {
    id: row.image.id,
    assetId: row.image.assetId,
    productId: row.productId,
    productName: row.productName,
    productSlug: row.productSlug,
    vendorId: row.vendorId,
    vendorName: row.vendorName,
    altText: row.image.altText,
    status: row.asset.status,
    image: buildPublicImage(row.asset, url, row.image.altText ?? row.productName),
    createdAt: row.image.createdAt.toISOString(),
  };
}

export function toAdminProductDetail(
  product: ProductEntity,
  vendor: { id: string; slug: string; name: string; displayName?: string | null },
  category: { id: string; name: string; slug: string },
  province: { id: string; code: string; name: string },
  variants: ProductVariantEntity[],
  images: {
    entity: ProductImageEntity;
    asset: MediaAssetEntity | null;
    url?: string | undefined;
  }[],
  certifications: ProductCertificationEntity[],
  /** The decision scan's link, by certification id; missing means `null`. */
  certificationUrls: ReadonlyMap<string, string> = new Map(),
): AdminProductDetail {
  return {
    id: product.id,
    vendorId: product.vendorId,
    categoryId: product.categoryId,
    originProvinceId: product.originProvinceId,
    name: product.name,
    slug: product.slug,
    summary: product.summary,
    description: product.description,
    status: product.status,
    publishedAt: product.publishedAt?.toISOString() ?? null,
    isFeatured: product.isFeatured,
    featuredSortOrder: product.featuredSortOrder,
    vendor: {
      id: vendor.id,
      slug: vendor.slug,
      displayName: vendor.displayName ?? vendor.name,
    },
    category: {
      id: category.id,
      name: category.name,
      slug: category.slug,
    },
    originProvince: {
      id: province.id,
      code: province.code,
      name: province.name,
    },
    variants: variants.map(toAdminProductVariant),
    images: images.map((img) => ({
      id: img.entity.id,
      assetId: img.entity.assetId,
      altText: img.entity.altText,
      sortOrder: img.entity.sortOrder,
      status: img.asset?.status ?? null,
      image: buildPublicImage(img.asset, img.url, img.entity.altText ?? product.name),
    })),
    certifications: certifications.map((c) => ({
      id: c.id,
      starRating: c.starRating as 3 | 4 | 5,
      certificateNumber: c.certificateNumber,
      issuingAuthority: c.issuingAuthority,
      issuedAt: c.issuedAt.toISOString(),
      expiresAt: c.expiresAt.toISOString(),
      documentAssetId: c.documentAssetId,
      documentUrl: certificationUrls.get(c.id) ?? null,
      status: c.status,
      isCurrent: c.isCurrent,
      verifiedByUserId: c.verifiedByUserId,
      verifiedAt: c.verifiedAt?.toISOString() ?? null,
      createdAt: c.createdAt.toISOString(),
    })),
    rejection: toProductRejection(product),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export type AdminProductSummary = z.infer<typeof AdminProductSummarySchema>;

/**
 * The review-queue row. Price and stock are derived the same way as the vendor
 * catalogue — cheapest variant, sum of sellable stock — so the two screens
 * never disagree about the same product.
 */
export function toAdminProductSummary(row: AdminProductRow): AdminProductSummary {
  const starRating = row.currentStarRating;

  return {
    id: row.product.id,
    name: row.product.name,
    slug: row.product.slug,
    vendorId: row.product.vendorId,
    vendorName: row.vendorName,
    categoryName: row.categoryName,
    priceMinor: row.minPriceMinor === null ? null : Number(row.minPriceMinor),
    stockQuantity: Number(row.availableStock),
    starRating: starRating === null ? null : (starRating as 3 | 4 | 5),
    status: row.product.status,
    isFeatured: row.product.isFeatured,
    packagingSpec: row.packagingSpec,
    lengthCm: row.lengthCm,
    widthCm: row.widthCm,
    heightCm: row.heightCm,
    submittedAt: row.submittedAt === null ? null : row.submittedAt.toISOString(),
    createdAt: row.product.createdAt.toISOString(),
    updatedAt: row.product.updatedAt.toISOString(),
  };
}

export type VendorProductSummary = z.infer<typeof VendorProductSummarySchema>;

export type VendorProductCertification = z.infer<typeof VendorProductCertificationSchema>;
export type VendorProductCertificationStats = z.infer<typeof VendorProductCertificationStatsSchema>;

/**
 * The representative variant of a catalogue row: the default one when there is
 * one, otherwise the first the repository returned (ordered default first,
 * then by name). A product without a default variant is not sellable, and the
 * row still has to show something a cooperative can act on.
 */
function representativeVariant(variants: ProductVariantEntity[]): ProductVariantEntity | undefined {
  return variants.find((variant) => variant.isDefault) ?? variants[0];
}

export function toVendorProductSummary(
  row: VendorProductRow,
  variants: ProductVariantEntity[],
  primaryImage: PublicImage | null = null,
): VendorProductSummary {
  const variant = representativeVariant(variants);
  const starRating = row.currentStarRating;

  return {
    id: row.product.id,
    name: row.product.name,
    slug: row.product.slug,
    summary: row.product.summary,
    status: row.product.status,
    categoryId: row.product.categoryId,
    originProvinceId: row.product.originProvinceId,
    ocopStarRating: starRating === null ? null : (starRating as 3 | 4 | 5),
    certificationExpiresAt: row.currentCertificationExpiresAt?.toISOString() ?? null,
    availableStock: Number(row.availableStock),
    minPriceMinor: row.minPriceMinor === null ? null : Number(row.minPriceMinor),
    variantCount: Number(row.variantCount),
    defaultVariant: variant ? toAdminProductVariant(variant) : null,
    primaryImage,
    publishedAt: row.product.publishedAt?.toISOString() ?? null,
    rejection: toProductRejection(row.product),
    createdAt: row.product.createdAt.toISOString(),
    updatedAt: row.product.updatedAt.toISOString(),
  };
}

export function toVendorProductCertification(
  row: VendorCertificationRow,
): VendorProductCertification {
  const { certification } = row;
  return {
    id: certification.id,
    productId: certification.productId,
    productName: row.productName,
    productSlug: row.productSlug,
    starRating: certification.starRating as 3 | 4 | 5,
    certificateNumber: certification.certificateNumber,
    issuingAuthority: certification.issuingAuthority,
    issuedAt: certification.issuedAt.toISOString(),
    expiresAt: certification.expiresAt.toISOString(),
    status: certification.status,
    isCurrent: certification.isCurrent,
    createdAt: certification.createdAt.toISOString(),
    variantCount: row.variantCount,
    renewsCertificationId: certification.renewsCertificationId,
    reviewNote: certification.reviewNote,
  };
}
