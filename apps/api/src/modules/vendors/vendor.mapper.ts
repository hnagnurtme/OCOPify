import type { z } from 'zod';

import { type mediaAssets } from '@/core/database/schema/media-assets.js';
import { type provinces } from '@/core/database/schema/provinces.js';
import { type regions } from '@/core/database/schema/regions.js';
import { type vendors } from '@/core/database/schema/vendors.js';

import type {
  PublicImageSchema,
  LocationSummarySchema,
  VendorCardSchema,
  AdminVendorDetailSchema,
} from './vendors.response.js';

export type VendorEntity = typeof vendors.$inferSelect;
export type MediaAssetEntity = typeof mediaAssets.$inferSelect;
export type ProvinceEntity = typeof provinces.$inferSelect;
export type RegionEntity = typeof regions.$inferSelect;

export type PublicImage = z.infer<typeof PublicImageSchema>;

export type LocationSummary = z.infer<typeof LocationSummarySchema>;

export type VendorCard = z.infer<typeof VendorCardSchema>;

export type AdminVendorDetail = z.infer<typeof AdminVendorDetailSchema>;

export interface VendorQueryResult {
  vendor: VendorEntity;
  publishedProductCount?: number;
  fiveStarProductCount?: number;
  logoAsset: MediaAssetEntity | null;
  coverAsset: MediaAssetEntity | null;
  province: ProvinceEntity | null;
  region: RegionEntity | null;
}

function buildPublicImage(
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

function buildLocation(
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
    ratingAverage: null,
    ratingCount: 0,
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
