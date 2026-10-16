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
  followerCount: z.number().default(0),
  chatResponseRate: z.number().default(95),
  farmerCount: z.number().default(0),
  totalSoldCount: z.number().default(0),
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

// ============================================================================
// VENDOR VOUCHERS SCHEMAS
// ============================================================================
export const VendorVoucherSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  description: z.union([z.string(), z.null()]),
  discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
  discountValue: z.number(),
  minOrderValueMinor: z.number(),
  maxDiscountMinor: z.union([z.number(), z.null()]),
  expiresAt: z.string(),
  isActive: z.boolean(),
});

export class VendorVouchersResponseDto extends createZodDto(
  z.object({ data: z.array(VendorVoucherSchema) }),
) {}

// ============================================================================
// VENDOR COLLECTIONS SCHEMAS
// ============================================================================
export const VendorCollectionItemSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.union([z.string(), z.null()]),
  cover: z.union([PublicImageSchema, z.null()]),
  productCount: z.number(),
  previewThumbnails: z.array(z.string()),
  remainingProductCount: z.number(),
});

export class VendorCollectionsPageResponseDto extends createZodDto(
  z.object({
    data: z.array(VendorCollectionItemSchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export const VendorCollectionDetailProductSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  thumbnail: z.union([PublicImageSchema, z.null()]),
  priceMinor: z.number(),
  ratingAverage: z.union([z.number(), z.null()]),
  ratingCount: z.number(),
  soldCount: z.number(),
  ocopStarRating: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  provinceName: z.union([z.string(), z.null()]),
});

export const RelatedCollectionSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  productCount: z.number(),
  cover: z.union([PublicImageSchema, z.null()]),
});

export const VendorCollectionDetailSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  description: z.union([z.string(), z.null()]),
  cover: z.union([PublicImageSchema, z.null()]),
  productCount: z.number(),
  vendor: z.object({
    id: z.string(),
    slug: z.string(),
    displayName: z.string(),
  }),
  products: z.array(VendorCollectionDetailProductSchema),
  productsMeta: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
  otherCollections: z.array(RelatedCollectionSchema),
});

export class VendorCollectionDetailResponseDto extends createZodDto(
  z.object({ data: VendorCollectionDetailSchema }),
) {}

// ============================================================================
// VENDOR STORY SCHEMAS
// ============================================================================
export const VendorStorySchema = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string(),
  excerpt: z.string(),
  body: z.string(),
  cover: z.union([PublicImageSchema, z.null()]),
  farmerCount: z.number(),
  totalSoldCount: z.number(),
  ocopCertifiedPercent: z.number(),
});

export class VendorStoryResponseDto extends createZodDto(
  z.object({ data: z.union([VendorStorySchema, z.null()]) }),
) {}

// ============================================================================
// VENDOR CATEGORIES SCHEMAS
// ============================================================================
export const VendorCategoryItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  productCount: z.number(),
});

export class VendorCategoriesResponseDto extends createZodDto(
  z.object({ data: z.array(VendorCategoryItemSchema) }),
) {}
