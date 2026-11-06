import { type Banner, type MediaAsset } from '@/core/database/schema/index.js';

import { type BannerTarget } from './dto/create-banner.dto.js';

export interface PublicImage {
  url: string;
  altText: string;
  width: number | null;
  height: number | null;
}

export interface PublicBannerCard {
  id: string;
  title: string;
  description: string;
  desktopImage: PublicImage;
  mobileImage: PublicImage | null;
  cta: BannerTarget | null;
  sortOrder: number;
}

export interface AdminBannerSummary {
  id: string;
  title: string;
  desktopImage: PublicImage;
  placement: 'HOME_HERO';
  startsAt: string;
  endsAt: string | null;
  sortOrder: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBannerDetail {
  id: string;
  title: string;
  description: string;
  desktopAssetId: string;
  mobileAssetId: string | null;
  desktopImage: PublicImage;
  mobileImage: PublicImage | null;
  cta: BannerTarget | null;
  placement: 'HOME_HERO';
  startsAt: string;
  endsAt: string | null;
  sortOrder: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function toBannerTarget(banner: Banner): BannerTarget | null {
  if (!banner.ctaLabel || !banner.targetType || !banner.targetValue) {
    return null;
  }

  const { targetType, ctaLabel, targetValue } = banner;

  switch (targetType) {
    case 'PRODUCT':
      return {
        type: 'PRODUCT',
        label: ctaLabel,
        productSlug: targetValue.productSlug ?? '',
      };
    case 'VENDOR':
      return {
        type: 'VENDOR',
        label: ctaLabel,
        vendorSlug: targetValue.vendorSlug ?? '',
      };
    case 'STORY':
      return {
        type: 'STORY',
        label: ctaLabel,
        storySlug: targetValue.storySlug ?? '',
      };
    case 'CATEGORY':
      return {
        type: 'CATEGORY',
        label: ctaLabel,
        categorySlug: targetValue.categorySlug ?? '',
      };
    case 'CATALOG': {
      const catalogTarget: Extract<BannerTarget, { type: 'CATALOG' }> = {
        type: 'CATALOG',
        label: ctaLabel,
      };
      if (targetValue.categorySlug !== undefined) {
        catalogTarget.categorySlug = targetValue.categorySlug;
      }
      if (targetValue.regionCode !== undefined) {
        catalogTarget.regionCode = targetValue.regionCode;
      }
      if (targetValue.provinceCode !== undefined) {
        catalogTarget.provinceCode = targetValue.provinceCode;
      }
      if (targetValue.ocopStarRating !== undefined) {
        catalogTarget.ocopStarRating = targetValue.ocopStarRating;
      }
      if (targetValue.isFeatured !== undefined) {
        catalogTarget.isFeatured = targetValue.isFeatured;
      }
      return catalogTarget;
    }
  }
}

export function toPublicImage(asset: MediaAsset, publicUrl: string): PublicImage {
  return {
    url: publicUrl,
    altText: asset.originalFileName,
    width: asset.width,
    height: asset.height,
  };
}

export function toPublicBannerCard(
  banner: Banner,
  desktopImage: PublicImage,
  mobileImage: PublicImage | null,
): PublicBannerCard {
  return {
    id: banner.id,
    title: banner.title,
    description: banner.description,
    desktopImage,
    mobileImage,
    cta: toBannerTarget(banner),
    sortOrder: banner.sortOrder,
  };
}

export function toAdminBannerSummary(
  banner: Banner,
  desktopImage: PublicImage,
): AdminBannerSummary {
  return {
    id: banner.id,
    title: banner.title,
    desktopImage,
    placement: 'HOME_HERO',
    startsAt: banner.startsAt.toISOString(),
    endsAt: banner.endsAt ? banner.endsAt.toISOString() : null,
    sortOrder: banner.sortOrder,
    status: banner.status,
    publishedAt: banner.publishedAt ? banner.publishedAt.toISOString() : null,
    createdAt: banner.createdAt.toISOString(),
    updatedAt: banner.updatedAt.toISOString(),
  };
}

export function toAdminBannerDetail(
  banner: Banner,
  desktopImage: PublicImage,
  mobileImage: PublicImage | null,
): AdminBannerDetail {
  return {
    id: banner.id,
    title: banner.title,
    description: banner.description,
    desktopAssetId: banner.desktopAssetId,
    mobileAssetId: banner.mobileAssetId,
    desktopImage,
    mobileImage,
    cta: toBannerTarget(banner),
    placement: 'HOME_HERO',
    startsAt: banner.startsAt.toISOString(),
    endsAt: banner.endsAt ? banner.endsAt.toISOString() : null,
    sortOrder: banner.sortOrder,
    status: banner.status,
    publishedAt: banner.publishedAt ? banner.publishedAt.toISOString() : null,
    createdAt: banner.createdAt.toISOString(),
    updatedAt: banner.updatedAt.toISOString(),
  };
}
