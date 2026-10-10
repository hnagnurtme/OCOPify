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

/** Chiến dịch Flash Sale công khai trên trang chủ */
export const PublicFlashSaleCampaignSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  serverTime: z.string(),
});

/** Thông tin sản phẩm công khai rút gọn trong thẻ Flash Sale */
export const FlashSaleProductSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  summary: z.string(),
  thumbnail: z.union([PublicImageSchema, z.null()]),
  origin: z.union([LocationSummarySchema, z.null()]),
  vendor: VendorSummarySchema,
  ocopStarRating: z.union([z.literal(3), z.literal(4), z.literal(5)]),
  soldCount: z.number(),
  ratingAverage: z.union([z.number(), z.null()]),
  ratingCount: z.number(),
});

/** Thẻ sản phẩm Flash Sale công khai (FlashSaleProductCard) */
export const FlashSaleProductCardSchema = z.object({
  id: z.string().describe('ID bản ghi mục flash sale (entry ID)'),
  product: FlashSaleProductSummarySchema,
  variantId: z.string(),
  variantName: z.string(),
  regularPriceMinor: z.number(),
  salePriceMinor: z.number(),
  currencyCode: z.string(),
  discountPercent: z.number(),
});

/** Tóm tắt chiến dịch Flash Sale cho Quản trị viên */
export const AdminFlashSaleSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.string(),
  publishedAt: z.union([z.string(), z.null()]),
  entryCount: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Mục sản phẩm khuyến mãi chi tiết cho Quản trị viên */
export const AdminFlashSaleEntrySchema = z.object({
  id: z.string(),
  flashSaleId: z.string(),
  variantId: z.string(),
  variantName: z.string(),
  variantSku: z.string(),
  productId: z.string(),
  productName: z.string(),
  productSlug: z.string(),
  regularPriceMinor: z.number(),
  salePriceMinor: z.number(),
  currencyCode: z.string(),
  discountPercent: z.number(),
  sortOrder: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Chi tiết chiến dịch Flash Sale toàn diện cho Quản trị viên */
export const AdminFlashSaleDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.string(),
  publishedAt: z.union([z.string(), z.null()]),
  entries: z.array(AdminFlashSaleEntrySchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/* ==========================================================================
   Envelope Response Classes (dành cho OpenAPI Decorators & Contract Gen)
   ========================================================================== */

export class PublicCurrentFlashSaleResponseDto extends createZodDto(
  z.object({
    data: z.union([PublicFlashSaleCampaignSchema, z.null()]),
  }),
) {}

export class FlashSaleProductCardPageResponseDto extends createZodDto(
  z.object({
    data: z.array(FlashSaleProductCardSchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class AdminFlashSaleSummaryPageResponseDto extends createZodDto(
  z.object({
    data: z.array(AdminFlashSaleSummarySchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class AdminFlashSaleDetailResponseDto extends createZodDto(
  z.object({
    data: AdminFlashSaleDetailSchema,
  }),
) {}

export class AdminFlashSaleEntryResponseDto extends createZodDto(
  z.object({
    data: AdminFlashSaleEntrySchema,
  }),
) {}
