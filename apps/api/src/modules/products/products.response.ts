import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { PRODUCT_REJECTION_REASON_CODES } from '@/core/database/schema/products.js';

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
  originalPriceMinor: z.union([z.number(), z.null()]).optional(),
  currencyCode: z.string(),
  soldCount: z.number(),
  ratingAverage: z.union([z.number(), z.null()]),
  ratingCount: z.number(),
  tags: z.array(z.string()).optional(),
});

export const ProductVariantSummarySchema = z.object({
  id: z.string(),
  sku: z.string(),
  name: z.string(),
  priceMinor: z.number(),
  originalPriceMinor: z.union([z.number(), z.null()]).optional(),
  stockQuantity: z.number().int().default(0),
  currencyCode: z.string(),
  isDefault: z.boolean(),
});

export const PublicCertificationSchema = z.object({
  starRating: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  certificateNumber: z.string(),
  issuingAuthority: z.string(),
  issuedAt: z.string(),
  expiresAt: z.string(),
  documentUrl: z.union([z.string(), z.null()]).optional(),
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
  stockQuantity: z.number().int(),
  currencyCode: z.string(),
  isDefault: z.boolean(),
  isActive: z.boolean(),
  // Seven packaging columns, nullable because rows created before migration
  // 0019 have nothing to fill them with (DR-0012 Q13).
  netWeightGrams: z.union([z.number().int(), z.null()]),
  grossWeightGrams: z.union([z.number().int(), z.null()]),
  lengthCm: z.union([z.number().int(), z.null()]),
  widthCm: z.union([z.number().int(), z.null()]),
  heightCm: z.union([z.number().int(), z.null()]),
  shelfLifeDays: z.union([z.number().int(), z.null()]),
  packagingSpec: z.union([z.string(), z.null()]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/**
 * Review state of a product photo, read from `media_assets.status` (DR-0055
 * §2): `PENDING` waits for the platform, `PUBLISHED` is approved, `REJECTED`
 * was refused and its file deleted. `null` only when the asset row is gone.
 */
export const ProductImageStatusSchema = z.enum(['PENDING', 'VERIFIED', 'PUBLISHED', 'REJECTED']);

export const AdminProductImageSchema = z.object({
  id: z.string(),
  assetId: z.string(),
  altText: z.union([z.string(), z.null()]),
  sortOrder: z.number(),
  status: z.union([ProductImageStatusSchema, z.null()]),
  image: z.union([PublicImageSchema, z.null()]),
});

/** One photo in the platform's review queue, with the product and shop it belongs to. */
export const AdminProductImageReviewItemSchema = z.object({
  id: z.string(),
  assetId: z.string(),
  productId: z.string(),
  productName: z.string(),
  productSlug: z.string(),
  vendorId: z.string(),
  vendorName: z.union([z.string(), z.null()]),
  altText: z.union([z.string(), z.null()]),
  status: ProductImageStatusSchema,
  image: z.union([PublicImageSchema, z.null()]),
  createdAt: z.string(),
});

export const AdminProductCertificationSchema = z.object({
  id: z.string(),
  starRating: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  certificateNumber: z.string(),
  issuingAuthority: z.string(),
  issuedAt: z.string(),
  expiresAt: z.string(),
  documentAssetId: z.string(),
  /* A link to the decision scan: public when the asset is, a ten-minute signed
     link when it lives in the private bucket (DR-0023). `null` when the asset
     is gone. */
  documentUrl: z.union([z.string(), z.null()]),
  status: z.string(),
  isCurrent: z.boolean(),
  verifiedByUserId: z.union([z.string(), z.null()]),
  verifiedAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
});

/**
 * The platform's last refusal of a product (Q37), or `null` when it was never
 * refused or the shop has since sent it back to review — resubmission clears
 * it (migration 0033). Who refused it is not exposed: the shop deals with "the
 * platform", not with a named reviewer.
 */
export const ProductRejectionSchema = z.union([
  z.object({
    reasonCodes: z.array(z.enum(PRODUCT_REJECTION_REASON_CODES)),
    note: z.union([z.string(), z.null()]),
    rejectedAt: z.string(),
  }),
  z.null(),
]);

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
  rejection: ProductRejectionSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

/**
 * One row of the platform's product review queue (DR-0016).
 *
 * `vendorId` alone cannot answer the reviewer's questions — whose shop, what
 * price, is there stock — so the row carries the owning shop's name, the
 * category name, the cheapest variant's price, the sellable stock and the
 * current OCOP star rating.
 *
 * The five nullable cases are spelled out instead of being left optional: a
 * product with no variant has no price, a product whose certificate is not
 * verified yet has no star rating, and the two names are read through
 * correlated sub-selects that return `null` if the referenced row has been
 * soft-deleted under the reviewer's feet.
 */
export const AdminProductSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  vendorId: z.string(),
  vendorName: z.union([z.string(), z.null()]),
  categoryName: z.union([z.string(), z.null()]),
  priceMinor: z.union([z.number(), z.null()]),
  stockQuantity: z.number().int(),
  starRating: z.union([z.literal(3), z.literal(4), z.literal(5), z.null()]),
  status: z.string(),
  isFeatured: z.boolean(),
  // Figma `396:17922` "Quy cách" and "Kích thước": the default variant's
  // packaging, null when the shop has not filled it or there is no default.
  packagingSpec: z.union([z.string(), z.null()]),
  lengthCm: z.union([z.number().int(), z.null()]),
  widthCm: z.union([z.number().int(), z.null()]),
  heightCm: z.union([z.number().int(), z.null()]),
  // DR-0042 §2 "Ngày đăng": the last time the shop sent it to review.
  submittedAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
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

export const ProductFacetsSchema = z.object({
  /** Products per OCOP star rating, counted without the star filter. */
  stars: z.array(
    z.object({
      value: z.union([z.literal(3), z.literal(4), z.literal(5)]),
      count: z.number().int(),
    }),
  ),
  /** Products per origin province code, counted without the province filter. */
  provinces: z.array(z.object({ code: z.string(), count: z.number().int() })),
});

export type ProductFacets = z.infer<typeof ProductFacetsSchema>;

export class ProductFacetsResponseDto extends createZodDto(
  z.object({ data: ProductFacetsSchema }),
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

export class AdminProductImageReviewPageResponseDto extends createZodDto(
  z.object({
    data: z.array(AdminProductImageReviewItemSchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

/**
 * One row of the vendor catalogue table (plan/02-vendor-catalog.md §5.2).
 *
 * Not `ProductCardSchema`: a card is the buyer's shape, already filtered
 * through `catalog_product_is_public`, so it can never carry a draft or a
 * product waiting for review — the two states this screen exists to show.
 *
 * `availableStock` and `minPriceMinor` are aggregates over the variants, and
 * `defaultVariant` is the row the inline stock editor writes to.
 */
export const VendorProductSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  summary: z.union([z.string(), z.null()]),
  status: z.string(),
  categoryId: z.string(),
  originProvinceId: z.string(),
  ocopStarRating: z.union([z.literal(3), z.literal(4), z.literal(5), z.null()]),
  certificationExpiresAt: z.union([z.string(), z.null()]),
  availableStock: z.number().int(),
  minPriceMinor: z.union([z.number().int(), z.null()]),
  variantCount: z.number().int(),
  defaultVariant: z.union([AdminProductVariantSchema, z.null()]),
  /* Figma's `Ảnh` column: the album's first image, or `null` for a product
     whose photos are not uploaded yet. */
  primaryImage: z.union([PublicImageSchema, z.null()]),
  publishedAt: z.union([z.string(), z.null()]),
  /* Why the platform sent this draft back (Q37); `null` otherwise. */
  rejection: ProductRejectionSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Feeds the three counters above the table; counted over the whole shop. */
export const VendorCatalogStatsSchema = z.object({
  sellingSkuCount: z.number().int(),
  lowStockCount: z.number().int(),
  outOfStockCount: z.number().int(),
});

export const VendorProductCertificationSchema = z.object({
  id: z.string(),
  productId: z.string(),
  productName: z.string(),
  productSlug: z.string(),
  starRating: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  certificateNumber: z.string(),
  issuingAuthority: z.string(),
  issuedAt: z.string(),
  expiresAt: z.string(),
  status: z.string(),
  isCurrent: z.boolean(),
  createdAt: z.string(),
  /** Variants of the certified product, what Figma calls "sản phẩm liên kết" (DR-0054 Q1). */
  variantCount: z.number().int(),
  /** Set on a renewal: the certificate it replaces. */
  renewsCertificationId: z.string().nullable(),
  /** The reviewer's note while the renewal is `NEED_INFO`. */
  reviewNote: z.string().nullable(),
});

export const VendorProductCertificationStatsSchema = z.object({
  /** Current certificates that have not lapsed, the expiring ones included. */
  validCount: z.number().int(),
  /** The part of `validCount` inside the 30-day warning window. */
  expiringSoonCount: z.number().int(),
  expiredCount: z.number().int(),
  /** Products off sale because their current certificate lapsed. */
  hiddenProductCount: z.number().int(),
});

export class VendorProductSummaryPageResponseDto extends createZodDto(
  z.object({
    data: z.array(VendorProductSummarySchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
      stats: VendorCatalogStatsSchema,
    }),
  }),
) {}

export class VendorProductCertificationResponseDto extends createZodDto(
  z.object({ data: VendorProductCertificationSchema }),
) {}

export class VendorProductCertificationPageResponseDto extends createZodDto(
  z.object({
    data: z.array(VendorProductCertificationSchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
      stats: VendorProductCertificationStatsSchema,
    }),
  }),
) {}

export class VendorProductVariantResponseDto extends createZodDto(
  z.object({ data: AdminProductVariantSchema }),
) {}

export const ReviewMediaSchema = z.object({
  type: z.enum(['IMAGE', 'VIDEO']),
  url: z.string(),
  thumbnailUrl: z.string().optional(),
});

export const ProductReviewItemSchema = z.object({
  id: z.string(),
  reviewerName: z.string(),
  reviewerAvatarUrl: z.union([z.string(), z.null()]),
  rating: z.number().int().min(1).max(5),
  content: z.string(),
  media: z.array(ReviewMediaSchema),
  variantName: z.union([z.string(), z.null()]),
  isVerifiedPurchase: z.boolean(),
  helpfulCount: z.number().int(),
  vendorReply: z.union([z.string(), z.null()]),
  vendorReplyAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
});

export const ProductReviewsSummarySchema = z.object({
  averageRating: z.number(),
  totalReviews: z.number().int(),
  breakdown: z.object({
    5: z.number().int(),
    4: z.number().int(),
    3: z.number().int(),
    2: z.number().int(),
    1: z.number().int(),
  }),
  mediaCount: z.number().int(),
});

export const ProductReviewsResponseSchema = z.object({
  data: z.array(ProductReviewItemSchema),
  summary: ProductReviewsSummarySchema,
  meta: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
});

export type ProductReviewsResponse = z.infer<typeof ProductReviewsResponseSchema>;

export class ProductReviewsResponseDto extends createZodDto(ProductReviewsResponseSchema) {}

/**
 * The same review seen from the shop's side: it needs to know which product
 * the review is about, which the storefront already knows from its URL.
 */
export const VendorReviewItemSchema = ProductReviewItemSchema.extend({
  productId: z.string(),
  productName: z.string(),
  productSlug: z.string(),
});

export const VendorReviewsResponseSchema = z.object({
  data: z.array(VendorReviewItemSchema),
  meta: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
    /** The counter the "Đánh giá · N" tab shows beside the tab label. */
    awaitingReplyCount: z.number().int(),
  }),
});

export type VendorReviewItem = z.infer<typeof VendorReviewItemSchema>;
export type VendorReviewsResponse = z.infer<typeof VendorReviewsResponseSchema>;

export class VendorReviewsResponseDto extends createZodDto(VendorReviewsResponseSchema) {}

export class VendorReviewResponseDto extends createZodDto(
  z.object({ data: VendorReviewItemSchema }),
) {}
