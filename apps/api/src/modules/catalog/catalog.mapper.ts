import type { z } from 'zod';

import { type banks } from '@/core/database/schema/banks.js';
import { type categories } from '@/core/database/schema/categories.js';
import { type mediaAssets } from '@/core/database/schema/media-assets.js';
import { type provinces } from '@/core/database/schema/provinces.js';
import { type regions } from '@/core/database/schema/regions.js';
import { type wards } from '@/core/database/schema/wards.js';

import type {
  PublicImageSchema,
  CategorySummarySchema,
  AdminCategoryResponseSchema,
  RegionSummarySchema,
  ProvinceSummarySchema,
  WardSummarySchema,
  BankSummarySchema,
  ProvinceMapStatItemSchema,
  ProvinceMapStatsResponseSchema,
} from './catalog.response.js';

export type CategoryEntity = typeof categories.$inferSelect;
export type MediaAssetEntity = typeof mediaAssets.$inferSelect;
export type RegionEntity = typeof regions.$inferSelect;
export type ProvinceEntity = typeof provinces.$inferSelect;
export type WardEntity = typeof wards.$inferSelect;
export type BankEntity = typeof banks.$inferSelect;

export type PublicImage = z.infer<typeof PublicImageSchema>;

export type CategorySummary = z.infer<typeof CategorySummarySchema>;

export type AdminCategoryResponse = z.infer<typeof AdminCategoryResponseSchema>;

export type RegionSummary = z.infer<typeof RegionSummarySchema>;

export type ProvinceSummary = z.infer<typeof ProvinceSummarySchema>;

export type WardSummary = z.infer<typeof WardSummarySchema>;

export type BankSummary = z.infer<typeof BankSummarySchema>;

export type ProvinceMapStatItem = z.infer<typeof ProvinceMapStatItemSchema>;

export type ProvinceMapStatsResponse = z.infer<typeof ProvinceMapStatsResponseSchema>;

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
    id: prov.id,
    code: prov.code,
    name: prov.name,
    regionCode,
  };
}

export function toWardSummary(ward: WardEntity): WardSummary {
  return {
    code: ward.code,
    name: ward.name,
  };
}

export function toBankSummary(bank: BankEntity): BankSummary {
  return {
    code: bank.code,
    name: bank.name,
    shortName: bank.shortName,
  };
}
