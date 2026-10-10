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

export const VendorSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  displayName: z.string(),
});

export const ProductCardSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  summary: z.string(),
  thumbnail: z.union([PublicImageSchema, z.null()]),
  origin: z.union([LocationSummarySchema, z.null()]),
  vendor: VendorSummarySchema,
  ocopStarRating: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  defaultVariantId: z.string(),
  defaultVariantName: z.string(),
  priceMinor: z.number(),
  currencyCode: z.string(),
  soldCount: z.number(),
  ratingAverage: z.union([z.number(), z.null()]),
  ratingCount: z.number(),
});

export const ProductVariantSummarySchema = z.object({
  id: z.string(),
  sku: z.string(),
  name: z.string(),
  priceMinor: z.number(),
  currencyCode: z.string(),
  isDefault: z.boolean(),
});

export const PublicCertificationSchema = z.object({
  starRating: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  certificateNumber: z.string(),
  issuingAuthority: z.string(),
  issuedAt: z.string(),
  expiresAt: z.string(),
});

export const CategorySummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  parentId: z.union([z.string(), z.null()]),
});

export const ProductDetailSchema = ProductCardSchema.extend({
  description: z.string(),
  category: CategorySummarySchema,
  images: z.array(PublicImageSchema),
  variants: z.array(ProductVariantSummarySchema),
  certification: PublicCertificationSchema,
});

export const AdminProductVariantSchema = z.object({
  id: z.string(),
  sku: z.string(),
  name: z.string(),
  priceMinor: z.number(),
  currencyCode: z.string(),
  isDefault: z.boolean(),
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const AdminProductImageSchema = z.object({
  id: z.string(),
  assetId: z.string(),
  altText: z.union([z.string(), z.null()]),
  sortOrder: z.number(),
  image: z.union([PublicImageSchema, z.null()]),
});

export const AdminProductCertificationSchema = z.object({
  id: z.string(),
  starRating: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  certificateNumber: z.string(),
  issuingAuthority: z.string(),
  issuedAt: z.string(),
  expiresAt: z.string(),
  documentAssetId: z.string(),
  status: z.string(),
  isCurrent: z.boolean(),
  verifiedByUserId: z.union([z.string(), z.null()]),
  verifiedAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
});

export const AdminProductDetailSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  categoryId: z.string(),
  originProvinceId: z.string(),
  name: z.string(),
  slug: z.string(),
  summary: z.union([z.string(), z.null()]),
  description: z.union([z.string(), z.null()]),
  status: z.string(),
  publishedAt: z.union([z.string(), z.null()]),
  isFeatured: z.boolean(),
  featuredSortOrder: z.number(),
  vendor: VendorSummarySchema,
  category: z.object({
    id: z.string(),
    name: z.string(),
    slug: z.string(),
  }),
  originProvince: z.object({
    id: z.string(),
    code: z.string(),
    name: z.string(),
  }),
  variants: z.array(AdminProductVariantSchema),
  images: z.array(AdminProductImageSchema),
  certifications: z.array(AdminProductCertificationSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const AdminProductSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  vendorId: z.string(),
  status: z.string(),
  isFeatured: z.boolean(),
  updatedAt: z.string(),
});

export class ProductCardPageResponseDto extends createZodDto(
  z.object({
    data: z.array(ProductCardSchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class ProductDetailResponseDto extends createZodDto(
  z.object({ data: ProductDetailSchema }),
) {}

export class AdminProductSummaryPageResponseDto extends createZodDto(
  z.object({
    data: z.array(AdminProductSummarySchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class AdminProductDetailResponseDto extends createZodDto(
  z.object({ data: AdminProductDetailSchema }),
) {}
