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
  code: z.string(),
  name: z.string(),
  regionCode: z.string(),
});

export const WardSummarySchema = z.object({
  code: z.string(),
  name: z.string(),
});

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
