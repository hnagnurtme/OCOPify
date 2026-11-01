import type { components } from '@repo/api-contract';

import {
  BANNER_TARGET_TYPES,
  type AdminBannerDetail,
  type AdminBannerSummary,
  type BannerCta,
  type BannerImage,
  type StorefrontVendor,
} from './types';

type RawBannerSummary = components['schemas']['AdminBannersPageResponseDto']['data'][number];
type RawBannerDetail = components['schemas']['AdminBannerDetailResponseDto']['data'];
type RawVendor = components['schemas']['AdminVendorDetailPageResponseDto']['data'][number];

/*
 * The one place a response enters the feature. Nullable columns arrive as
 * `unknown`; each is narrowed with a runtime check rather than a cast, so a
 * contract drift shows up as an absent value rather than a lie (rule 12 §I.3).
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toImage(value: unknown): BannerImage | null {
  if (!isRecord(value)) return null;
  const url = text(value['url']);
  if (url === null) return null;
  return {
    url,
    altText: text(value['altText']) ?? '',
    width: count(value['width']),
    height: count(value['height']),
  };
}

function toCta(value: unknown): BannerCta | null {
  if (!isRecord(value)) return null;
  const type = BANNER_TARGET_TYPES.find((candidate) => candidate === value['type']);
  const label = text(value['label']);
  if (type === undefined || label === null) return null;

  switch (type) {
    case 'PRODUCT':
      return { type, label, productSlug: text(value['productSlug']) ?? '' };
    case 'VENDOR':
      return { type, label, vendorSlug: text(value['vendorSlug']) ?? '' };
    case 'STORY':
      return { type, label, storySlug: text(value['storySlug']) ?? '' };
    case 'CATEGORY':
      return { type, label, categorySlug: text(value['categorySlug']) ?? '' };
    case 'CATALOG': {
      const categorySlug = text(value['categorySlug']);
      return categorySlug === null ? { type, label } : { type, label, categorySlug };
    }
  }
}

export function toBannerSummary(raw: RawBannerSummary): AdminBannerSummary {
  return {
    ...raw,
    endsAt: text(raw.endsAt),
    publishedAt: text(raw.publishedAt),
    desktopImage: toImage(raw.desktopImage) ?? { url: '', altText: '', width: null, height: null },
  };
}

export function toBannerDetail(raw: RawBannerDetail): AdminBannerDetail {
  return {
    ...raw,
    endsAt: text(raw.endsAt),
    publishedAt: text(raw.publishedAt),
    mobileAssetId: text(raw.mobileAssetId),
    desktopImage: toImage(raw.desktopImage) ?? { url: '', altText: '', width: null, height: null },
    mobileImage: toImage(raw.mobileImage),
    cta: toCta(raw.cta),
  };
}

export function toStorefrontVendor(raw: RawVendor): StorefrontVendor {
  const location = isRecord(raw.location) ? raw.location : null;
  return {
    id: raw.id,
    name: text(raw.displayName) ?? raw.name,
    slug: raw.slug,
    operationalStatus: raw.operationalStatus,
    isActive: raw.isActive,
    isFeatured: raw.isFeatured,
    featuredSortOrder: raw.featuredSortOrder,
    logoUrl: toImage(raw.logo)?.url ?? null,
    provinceName: location === null ? null : text(location['provinceName']),
  };
}
