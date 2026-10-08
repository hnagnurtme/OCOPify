import { type mediaAssets } from '@/core/database/schema/media-assets.js';
import { type provinces } from '@/core/database/schema/provinces.js';
import { type regions } from '@/core/database/schema/regions.js';
import { type vendors } from '@/core/database/schema/vendors.js';

export type VendorEntity = typeof vendors.$inferSelect;
export type MediaAssetEntity = typeof mediaAssets.$inferSelect;
export type ProvinceEntity = typeof provinces.$inferSelect;
export type RegionEntity = typeof regions.$inferSelect;

export interface PublicImage {
  url: string;
  altText: string;
  width: number | null;
  height: number | null;
}

export interface LocationSummary {
  provinceCode: string;
  provinceName: string;
  regionCode: string;
  regionName: string;
}

export interface VendorCard {
  id: string;
  slug: string;
  displayName: string;
  description: string;
  logo: PublicImage | null;
  cover: PublicImage | null;
  location: LocationSummary | null;
  publishedProductCount: number;
  fiveStarProductCount: number;
  ratingAverage: number | null;
  ratingCount: number;
}

export interface AdminVendorDetail {
  id: string;
  name: string;
  displayName: string | null;
  slug: string;
  entityType: string | null;
  taxId: string | null;
  hotline: string | null;
  legalRepresentativeName: string | null;
  addressProvince: string | null;
  addressDistrict: string | null;
  addressWard: string | null;
  addressDetail: string | null;
  description: string | null;
  operationalStatus: string;
  isFeatured: boolean;
  featuredSortOrder: number;
  isActive: boolean;
  logo: PublicImage | null;
  cover: PublicImage | null;
  location: LocationSummary | null;
  createdAt: string;
  updatedAt: string;
}

export interface VendorQueryResult {
  vendor: VendorEntity;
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
    publishedProductCount: 0,
    fiveStarProductCount: 0,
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
