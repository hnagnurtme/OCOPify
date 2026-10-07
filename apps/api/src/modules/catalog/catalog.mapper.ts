import { type categories } from '@/core/database/schema/categories.js';
import { type mediaAssets } from '@/core/database/schema/media-assets.js';
import { type provinces } from '@/core/database/schema/provinces.js';
import { type regions } from '@/core/database/schema/regions.js';

export type CategoryEntity = typeof categories.$inferSelect;
export type MediaAssetEntity = typeof mediaAssets.$inferSelect;
export type RegionEntity = typeof regions.$inferSelect;
export type ProvinceEntity = typeof provinces.$inferSelect;

export interface PublicImage {
  url: string;
  altText: string;
  width: number | null;
  height: number | null;
}

export interface CategorySummary {
  id: string;
  slug: string;
  name: string;
  parentId: string | null;
  image: PublicImage | null;
  sortOrder: number;
}

export interface AdminCategoryResponse {
  id: string;
  slug: string;
  name: string;
  parentId: string | null;
  imageAssetId: string | null;
  image: PublicImage | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RegionSummary {
  code: string;
  slug: string;
  name: string;
  sortOrder: number;
}

export interface ProvinceSummary {
  code: string;
  name: string;
  regionCode: string;
}

export function toCategorySummary(
  cat: CategoryEntity,
  imageAsset?: MediaAssetEntity | null,
  publicUrl?: string,
): CategorySummary {
  let image: PublicImage | null = null;
  if (imageAsset && publicUrl) {
    image = {
      url: publicUrl,
      altText: cat.name,
      width: imageAsset.width,
      height: imageAsset.height,
    };
  }

  return {
    id: cat.id,
    slug: cat.slug,
    name: cat.name,
    parentId: cat.parentId,
    image,
    sortOrder: cat.sortOrder,
  };
}

export function toAdminCategoryResponse(
  cat: CategoryEntity,
  imageAsset?: MediaAssetEntity | null,
  publicUrl?: string,
): AdminCategoryResponse {
  let image: PublicImage | null = null;
  if (imageAsset && publicUrl) {
    image = {
      url: publicUrl,
      altText: cat.name,
      width: imageAsset.width,
      height: imageAsset.height,
    };
  }

  return {
    id: cat.id,
    slug: cat.slug,
    name: cat.name,
    parentId: cat.parentId,
    imageAssetId: cat.imageAssetId,
    image,
    sortOrder: cat.sortOrder,
    isActive: cat.isActive,
    createdAt: cat.createdAt.toISOString(),
    updatedAt: cat.updatedAt.toISOString(),
  };
}

export function toRegionSummary(reg: RegionEntity): RegionSummary {
  return {
    code: reg.code,
    slug: reg.slug,
    name: reg.name,
    sortOrder: reg.sortOrder,
  };
}

export function toProvinceSummary(prov: ProvinceEntity, regionCode: string): ProvinceSummary {
  return {
    code: prov.code,
    name: prov.name,
    regionCode,
  };
}
