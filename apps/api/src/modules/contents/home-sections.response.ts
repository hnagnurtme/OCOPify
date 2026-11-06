import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { ProductCardSchema } from '@/modules/products/index.js';

import { HOME_SECTION_DISPLAY_TYPES, HOME_SECTION_SELECTION_MODES } from './dto/index.js';

/*
 * The vendor and flash-sale card shapes are restated here because their
 * modules publish only the TypeScript types through `index.ts`, and a module
 * may not import another module's internals (rule 02 §A3). The service builds
 * every response as `z.infer` of these schemas from `VendorCard`,
 * `FlashSaleProductCard` and `PublicFlashSaleCampaign`, so a field that drifts
 * on either side is a compile error, not a silent contract lie.
 */

const PublicImageSchema = z.object({
  url: z.string(),
  altText: z.string(),
  width: z.union([z.number(), z.null()]),
  height: z.union([z.number(), z.null()]),
});

const LocationSummarySchema = z.object({
  provinceCode: z.string(),
  provinceName: z.string(),
  regionCode: z.string(),
  regionName: z.string(),
});

const VendorSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  displayName: z.string(),
});

export const HomeSectionVendorCardSchema = z.object({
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
  followerCount: z.number(),
  chatResponseRate: z.number(),
  farmerCount: z.number(),
  totalSoldCount: z.number(),
});

export const HomeSectionFlashSaleCampaignSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  serverTime: z.string(),
});

export const HomeSectionFlashSaleProductCardSchema = z.object({
  id: z.string(),
  product: z.object({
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
  }),
  variantId: z.string(),
  variantName: z.string(),
  regularPriceMinor: z.number(),
  salePriceMinor: z.number(),
  currencyCode: z.string(),
  discountPercent: z.number(),
});

/**
 * One block of the home page. Exactly one of the three content fields is
 * filled, by `displayType`: `products` for `CAROUSEL`, `flashSale` for
 * `FLASH_SALE`, `vendors` for `BRAND_LIST`. The other two are empty, so a
 * client can render without a union the generated contract cannot express.
 */
export const PublicHomeSectionSchema = z.object({
  id: z.string(),
  title: z.string(),
  displayType: z.enum(HOME_SECTION_DISPLAY_TYPES),
  sortOrder: z.number().int(),
  products: z.array(ProductCardSchema),
  flashSale: z.union([
    z.object({
      campaign: HomeSectionFlashSaleCampaignSchema,
      items: z.array(HomeSectionFlashSaleProductCardSchema),
    }),
    z.null(),
  ]),
  vendors: z.array(HomeSectionVendorCardSchema),
});

export const AdminHomeSectionProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  status: z.string(),
  /** False when the product is attached but not on the storefront right now. */
  isPublic: z.boolean(),
});

export const AdminHomeSectionSchema = z.object({
  id: z.string(),
  title: z.string(),
  displayType: z.enum(HOME_SECTION_DISPLAY_TYPES),
  maxItems: z.number().int(),
  selectionMode: z.enum(HOME_SECTION_SELECTION_MODES),
  sortOrder: z.number().int(),
  isPublished: z.boolean(),
  /** Hand-picked products in display order; only a `CAROUSEL` reads them. */
  products: z.array(AdminHomeSectionProductSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type PublicHomeSection = z.infer<typeof PublicHomeSectionSchema>;
export type AdminHomeSection = z.infer<typeof AdminHomeSectionSchema>;
export type AdminHomeSectionProduct = z.infer<typeof AdminHomeSectionProductSchema>;

export class PublicHomeSectionsResponseDto extends createZodDto(
  z.object({ data: z.array(PublicHomeSectionSchema) }),
) {}

export class AdminHomeSectionsResponseDto extends createZodDto(
  z.object({ data: z.array(AdminHomeSectionSchema) }),
) {}

export class AdminHomeSectionResponseDto extends createZodDto(
  z.object({ data: AdminHomeSectionSchema }),
) {}
