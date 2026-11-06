import type { components } from '@repo/api-contract';

/*
 * Every shape starts at the generated contract. `openapi-typescript` renders a
 * nullable column as `T | unknown`, which collapses to `unknown`, so those keys
 * are restated as `T | null` here and narrowed at runtime in `normalize.ts` —
 * the same pattern as `features/admin-products/types.ts`.
 */

type RawBannerSummary = components['schemas']['AdminBannersPageResponseDto']['data'][number];
type RawBannerDetail = components['schemas']['AdminBannerDetailResponseDto']['data'];
type RawVendor = components['schemas']['AdminVendorDetailPageResponseDto']['data'][number];

export type BannerStatus = RawBannerSummary['status'];

export interface BannerImage {
  url: string;
  altText: string;
  width: number | null;
  height: number | null;
}

export interface AdminBannerSummary extends Omit<
  RawBannerSummary,
  'endsAt' | 'publishedAt' | 'desktopImage'
> {
  endsAt: string | null;
  publishedAt: string | null;
  desktopImage: BannerImage;
}

/** The CTA union exactly as the API states it; `null` when the banner has no button. */
export type BannerCta = NonNullable<components['schemas']['CreateBannerDto']['cta']>;
export type BannerTargetType = BannerCta['type'];

/** The five destinations `BannerTargetSchema` accepts, in the order the select lists them. */
export const BANNER_TARGET_TYPES = [
  'PRODUCT',
  'VENDOR',
  'STORY',
  'CATEGORY',
  'CATALOG',
] as const satisfies readonly BannerTargetType[];

export interface AdminBannerDetail extends Omit<
  RawBannerDetail,
  'endsAt' | 'publishedAt' | 'mobileAssetId' | 'desktopImage' | 'mobileImage' | 'cta'
> {
  endsAt: string | null;
  publishedAt: string | null;
  mobileAssetId: string | null;
  desktopImage: BannerImage;
  mobileImage: BannerImage | null;
  cta: BannerCta | null;
}

export interface AdminBannerList {
  items: AdminBannerSummary[];
  meta: components['schemas']['AdminBannersPageResponseDto']['meta'];
}

export type CreateBannerBody = components['schemas']['CreateBannerDto'];
export type UpdateBannerBody = components['schemas']['UpdateBannerDto'];

/** One cooperative as the brand tab needs it. */
export interface StorefrontVendor {
  id: string;
  name: string;
  slug: string;
  operationalStatus: RawVendor['operationalStatus'];
  isActive: boolean;
  isFeatured: boolean;
  featuredSortOrder: number;
  logoUrl: string | null;
  provinceName: string | null;
}

/**
 * The storefront lists a featured vendor only when it is active and ready for
 * sale (`vendors.repository.ts` `findPublicVendors`). A featured flag on any
 * other vendor is kept, but it does not reach the home page, and the card has
 * to say so (plan/09 §3.5, DR-0042 deviation #34).
 */
export function isShownOnHome(vendor: StorefrontVendor): boolean {
  return vendor.isActive && vendor.operationalStatus === 'READY_FOR_SALE';
}

/* ==========================================================================
   "Phân khu Nổi bật" (Figma 449:23138, Q39)
   ========================================================================== */

export type AdminHomeSection =
  components['schemas']['AdminHomeSectionsResponseDto']['data'][number];
export type HomeSectionDisplayType = AdminHomeSection['displayType'];
export type HomeSectionProduct = AdminHomeSection['products'][number];
export type CreateHomeSectionBody = components['schemas']['CreateHomeSectionDto'];
export type UpdateHomeSectionBody = components['schemas']['UpdateHomeSectionDto'];

/** The three display types the select offers, in the order Figma lists them. */
export const HOME_SECTION_DISPLAY_TYPES = [
  'CAROUSEL',
  'FLASH_SALE',
  'BRAND_LIST',
] as const satisfies readonly HomeSectionDisplayType[];

/** `ck_home_sections_max_items`. */
export const HOME_SECTION_MAX_ITEMS = 50;

/** One product the carousel picker offers or holds. */
export interface PickedProduct {
  id: string;
  name: string;
  /** `null` when the picker did not learn it (a product read from a section). */
  vendorName: string | null;
  /** `false` for a product already attached that is not on the storefront now. */
  isPublic: boolean;
}

export const STOREFRONT_TABS = ['banners', 'sections', 'brands'] as const;
export type StorefrontTab = (typeof STOREFRONT_TABS)[number];
