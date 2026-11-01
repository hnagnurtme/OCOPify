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

export const STOREFRONT_TABS = ['banners', 'sections', 'brands'] as const;
export type StorefrontTab = (typeof STOREFRONT_TABS)[number];
