import type { z } from 'zod';

import { type mediaAssets } from '@/core/database/schema/media-assets.js';
import { type provinces } from '@/core/database/schema/provinces.js';
import { type regions } from '@/core/database/schema/regions.js';
import { type stories } from '@/core/database/schema/stories.js';
import { type vendorCollections } from '@/core/database/schema/vendor-collections.js';
import { type vendorVouchers } from '@/core/database/schema/vendor-vouchers.js';
import { type vendors } from '@/core/database/schema/vendors.js';

import type {
  PublicImageSchema,
  LocationSummarySchema,
  VendorCardSchema,
  AdminVendorDetailSchema,
  VendorVoucherSchema,
  VendorCollectionItemSchema,
  VendorCollectionDetailSchema,
  VendorStorySchema,
} from './vendors.response.js';

export type VendorEntity = typeof vendors.$inferSelect;
export type MediaAssetEntity = typeof mediaAssets.$inferSelect;
export type ProvinceEntity = typeof provinces.$inferSelect;
export type RegionEntity = typeof regions.$inferSelect;

export type PublicImage = z.infer<typeof PublicImageSchema>;
export type LocationSummary = z.infer<typeof LocationSummarySchema>;
export type VendorCard = z.infer<typeof VendorCardSchema>;
export type AdminVendorDetail = z.infer<typeof AdminVendorDetailSchema>;
export type VendorVoucher = z.infer<typeof VendorVoucherSchema>;
export type VendorCollectionItem = z.infer<typeof VendorCollectionItemSchema>;
export type VendorCollectionDetail = z.infer<typeof VendorCollectionDetailSchema>;
export type VendorStory = z.infer<typeof VendorStorySchema>;

export interface VendorQueryResult {
  vendor: VendorEntity;
  publishedProductCount?: number;
  fiveStarProductCount?: number;
  ratingAverage?: number | null;
  ratingCount?: number;
  logoAsset: MediaAssetEntity | null;
  coverAsset: MediaAssetEntity | null;
  province: ProvinceEntity | null;
  region: RegionEntity | null;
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

export function buildLocation(
  prov: ProvinceEntity | null,
  reg: RegionEntity | null,
): LocationSummary | null {
  if (!prov || !reg) return null;
  return {
    provinceCode: prov.code,
    provinceName: prov.name,
    regionCode: reg.code,
    regionName: reg.name,
  };
}

export function toVendorCard(
  row: VendorQueryResult,
  logoUrl?: string,
  coverUrl?: string,
): VendorCard {
  const displayName = row.vendor.displayName ?? row.vendor.name;
  return {
    id: row.vendor.id,
    slug: row.vendor.slug,
    displayName,
    description: row.vendor.description ?? '',
    logo: buildPublicImage(row.logoAsset, logoUrl, displayName),
    cover: buildPublicImage(row.coverAsset, coverUrl, displayName),
    location: buildLocation(row.province, row.region),
    publishedProductCount: row.publishedProductCount ?? 0,
    fiveStarProductCount: row.fiveStarProductCount ?? 0,
    ratingAverage: row.ratingAverage ?? null,
    ratingCount: row.ratingCount ?? 0,
    followerCount: row.vendor.followerCount,
    chatResponseRate: row.vendor.chatResponseRate,
    farmerCount: row.vendor.farmerCount,
    totalSoldCount: row.vendor.totalSoldCount,
  };
}

export function toVendorVoucher(voucher: typeof vendorVouchers.$inferSelect): VendorVoucher {
  return {
    id: voucher.id,
    code: voucher.code,
    title: voucher.title,
    description: voucher.description,
    discountType: voucher.discountType,
    discountValue: voucher.discountValue,
    minOrderValueMinor: Number(voucher.minOrderValueMinor),
    maxDiscountMinor: voucher.maxDiscountMinor ? Number(voucher.maxDiscountMinor) : null,
    expiresAt: voucher.expiresAt.toISOString(),
    isActive: voucher.isActive,
  };
}

export function toVendorCollectionItem(
  collection: typeof vendorCollections.$inferSelect,
  productCount: number,
  previewThumbnails: string[],
  coverAsset: MediaAssetEntity | null,
  coverUrl?: string,
): VendorCollectionItem {
  return {
    id: collection.id,
    slug: collection.slug,
    title: collection.title,
    description: collection.description,
    cover: buildPublicImage(coverAsset, coverUrl, collection.title),
    productCount,
    previewThumbnails: previewThumbnails.slice(0, 4),
    remainingProductCount: Math.max(0, productCount - previewThumbnails.slice(0, 4).length),
  };
}

export function toVendorStory(
  story: typeof stories.$inferSelect | null,
  vendor: VendorEntity,
  coverAsset: MediaAssetEntity | null,
  coverUrl?: string,
): VendorStory | null {
  const displayName = vendor.displayName ?? vendor.name;
  if (!story) {
    return {
      id: vendor.id,
      title: 'Câu Chuyện Nhà Vườn',
      slug: vendor.slug,
      excerpt: `Khám phá câu chuyện hình thành và tinh hoa văn hóa nông sản OCOP của ${displayName}.`,
      body:
        vendor.description ??
        `Hợp tác xã ${displayName} hướng đến xây dựng chuỗi giá trị nông sản sạch, minh bạch và gắn kết chặt chẽ với cộng đồng nông dân địa phương.`,
      cover: buildPublicImage(coverAsset, coverUrl, displayName),
      farmerCount: vendor.farmerCount,
      totalSoldCount: vendor.totalSoldCount,
      ocopCertifiedPercent: 100,
    };
  }
  return {
    id: story.id,
    title: story.title,
    slug: story.slug,
    excerpt: story.excerpt,
    body: story.body,
    cover: buildPublicImage(coverAsset, coverUrl, story.title),
    farmerCount: vendor.farmerCount,
    totalSoldCount: vendor.totalSoldCount,
    ocopCertifiedPercent: 100,
  };
}

export function toAdminVendorDetail(
  row: VendorQueryResult,
  logoUrl?: string,
  coverUrl?: string,
): AdminVendorDetail {
  const displayName = row.vendor.displayName ?? row.vendor.name;
  return {
    id: row.vendor.id,
    name: row.vendor.name,
    displayName: row.vendor.displayName,
    slug: row.vendor.slug,
    entityType: row.vendor.entityType,
    taxId: row.vendor.taxId,
    hotline: row.vendor.hotline,
    legalRepresentativeName: row.vendor.legalRepresentativeName,
    addressProvince: row.vendor.addressProvince,
    addressDistrict: row.vendor.addressDistrict,
    addressWard: row.vendor.addressWard,
    addressDetail: row.vendor.addressDetail,
    description: row.vendor.description,
    operationalStatus: row.vendor.operationalStatus,
    isFeatured: row.vendor.isFeatured,
    featuredSortOrder: row.vendor.featuredSortOrder,
    isActive: row.vendor.isActive,
    logo: buildPublicImage(row.logoAsset, logoUrl, displayName),
    cover: buildPublicImage(row.coverAsset, coverUrl, displayName),
    location: buildLocation(row.province, row.region),
    createdAt: row.vendor.createdAt.toISOString(),
    updatedAt: row.vendor.updatedAt.toISOString(),
  };
}
