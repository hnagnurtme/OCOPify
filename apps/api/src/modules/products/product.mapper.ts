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
  AdminProductCertificationSchema,
  AdminProductDetailSchema,
  AdminProductSummarySchema,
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

export type AdminProductCertification = z.infer<typeof AdminProductCertificationSchema>;

export type AdminProductDetail = z.infer<typeof AdminProductDetailSchema>;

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
    currencyCode: row.defaultVariant.currencyCode,
    soldCount: 0,
    ratingAverage: null,
    ratingCount: 0,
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
    variants: variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      name: v.name,
      priceMinor: Number(v.priceMinor),
      stockQuantity: v.stockQuantity,
      currencyCode: v.currencyCode,
      isDefault: v.isDefault,
      isActive: v.isActive,
      createdAt: v.createdAt.toISOString(),
      updatedAt: v.updatedAt.toISOString(),
    })),
    images: images.map((img) => ({
      id: img.entity.id,
      assetId: img.entity.assetId,
      altText: img.entity.altText,
      sortOrder: img.entity.sortOrder,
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
      status: c.status,
      isCurrent: c.isCurrent,
      verifiedByUserId: c.verifiedByUserId,
      verifiedAt: c.verifiedAt?.toISOString() ?? null,
      createdAt: c.createdAt.toISOString(),
    })),
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export type AdminProductSummary = z.infer<typeof AdminProductSummarySchema>;
