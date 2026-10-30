import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const PublicImageSchema = z.object({
  url: z.string(),
  altText: z.string(),
  width: z.union([z.number(), z.null()]),
  height: z.union([z.number(), z.null()]),
});

export const CategorySummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  parentId: z.union([z.string(), z.null()]),
  image: z.union([PublicImageSchema, z.null()]),
  sortOrder: z.number(),
});

export const AdminCategoryResponseSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  parentId: z.union([z.string(), z.null()]),
  imageAssetId: z.union([z.string(), z.null()]),
  image: z.union([PublicImageSchema, z.null()]),
  sortOrder: z.number(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const RegionSummarySchema = z.object({
  code: z.string(),
  slug: z.string(),
  name: z.string(),
  sortOrder: z.number(),
});

export const ProvinceSummarySchema = z.object({
  /*
   * The id is here because every write that names a province takes one:
   * `CreateProductDto.originProvinceId` and `UpdateVendorProfileDto.provinceId`
   * are both UUIDs, and this is the only endpoint that lists provinces. Without
   * it a form could show the list and still not submit (DR-0015).
   */
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  regionCode: z.string(),
});

export const WardSummarySchema = z.object({
  code: z.string(),
  name: z.string(),
});

export const ProvinceMapStatItemSchema = z.object({
  provinceCode: z.string(),
  provinceName: z.string(),
  regionCode: z.string(),
  productCount: z.number().int(),
  fiveStarCount: z.number().int(),
  fourStarCount: z.number().int(),
  threeStarCount: z.number().int(),
  vendorCount: z.number().int(),
  topVendorNames: z.array(z.string()),
});

export const ProvinceMapStatsResponseSchema = z.object({
  totalProvinces: z.number().int(),
  totalProducts: z.number().int(),
  totalVendors: z.number().int(),
  provinces: z.array(ProvinceMapStatItemSchema),
});

export class ProvinceMapStatsResponseDto extends createZodDto(
  z.object({ data: ProvinceMapStatsResponseSchema }),
) {}

export const BankSummarySchema = z.object({
  code: z.string(),
  name: z.string(),
  shortName: z.string(),
});

export class CategorySummaryListResponseDto extends createZodDto(
  z.object({ data: z.array(CategorySummarySchema) }),
) {}

export class RegionSummaryListResponseDto extends createZodDto(
  z.object({ data: z.array(RegionSummarySchema) }),
) {}

export class ProvinceSummaryListResponseDto extends createZodDto(
  z.object({ data: z.array(ProvinceSummarySchema) }),
) {}

export class WardSummaryListResponseDto extends createZodDto(
  z.object({ data: z.array(WardSummarySchema) }),
) {}

export class BankSummaryListResponseDto extends createZodDto(
  z.object({ data: z.array(BankSummarySchema) }),
) {}

export class AdminCategoryResponseListResponseDto extends createZodDto(
  z.object({ data: z.array(AdminCategoryResponseSchema) }),
) {}

export class AdminCategoryResponseResponseDto extends createZodDto(
  z.object({ data: AdminCategoryResponseSchema }),
) {}
