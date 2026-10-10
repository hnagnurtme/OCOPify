import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const PublicImageSchema = z.object({
  url: z.string(),
  altText: z.string(),
  width: z.union([z.number(), z.null()]),
  height: z.union([z.number(), z.null()]),
});

export const LocationSummarySchema = z.object({
  provinceCode: z.string(),
  provinceName: z.string(),
  regionCode: z.string(),
  regionName: z.string(),
});

export const VendorCardSchema = z.object({
  id: z.string(),
  slug: z.string(),
  displayName: z.string(),
  description: z.string(),
  logo: z.union([PublicImageSchema, z.null()]),
  cover: z.union([PublicImageSchema, z.null()]),
  location: z.union([LocationSummarySchema, z.null()]),
  publishedProductCount: z.number(),
  fiveStarProductCount: z.number(),
  ratingAverage: z.union([z.number(), z.null()]),
  ratingCount: z.number(),
});

export const AdminVendorDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  displayName: z.union([z.string(), z.null()]),
  slug: z.string(),
  entityType: z.union([z.string(), z.null()]),
  taxId: z.union([z.string(), z.null()]),
  hotline: z.union([z.string(), z.null()]),
  legalRepresentativeName: z.union([z.string(), z.null()]),
  addressProvince: z.union([z.string(), z.null()]),
  addressDistrict: z.union([z.string(), z.null()]),
  addressWard: z.union([z.string(), z.null()]),
  addressDetail: z.union([z.string(), z.null()]),
  description: z.union([z.string(), z.null()]),
  operationalStatus: z.string(),
  isFeatured: z.boolean(),
  featuredSortOrder: z.number(),
  isActive: z.boolean(),
  logo: z.union([PublicImageSchema, z.null()]),
  cover: z.union([PublicImageSchema, z.null()]),
  location: z.union([LocationSummarySchema, z.null()]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export class VendorCardPageResponseDto extends createZodDto(
  z.object({
    data: z.array(VendorCardSchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class VendorCardResponseDto extends createZodDto(z.object({ data: VendorCardSchema })) {}

export class AdminVendorDetailPageResponseDto extends createZodDto(
  z.object({
    data: z.array(AdminVendorDetailSchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class AdminVendorDetailResponseDto extends createZodDto(
  z.object({ data: AdminVendorDetailSchema }),
) {}
