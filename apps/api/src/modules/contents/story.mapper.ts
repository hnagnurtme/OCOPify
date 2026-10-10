import {
  type MediaAsset,
  type Province,
  type Region,
  type Story,
  type Vendor,
} from '@/core/database/schema/index.js';

import { type PublicImage, toPublicImage } from './banner.mapper.js';
import { calculateReadingTimeMinutes } from './dto/create-story.dto.js';

export interface PublicStoryCard {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  cover: PublicImage;
  readingTimeMinutes: number;
  publishedAt: string;
  vendor: { id: string; name: string; slug: string } | null;
  location: {
    provinceCode: string;
    provinceName: string;
    regionCode: string;
    regionName: string;
  } | null;
}

export interface PublicStoryDetail extends PublicStoryCard {
  body: string;
  bodyFormat: 'MARKDOWN';
}

export interface AdminStorySummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  vendorName: string | null;
  provinceName: string | null;
  isFeatured: boolean;
  featuredSortOrder: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStoryDetail {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  coverAssetId: string;
  coverImage: PublicImage;
  readingTimeMinutes: number;
  vendor: { id: string; name: string; slug: string } | null;
  location: {
    provinceCode: string;
    provinceName: string;
    regionCode: string;
    regionName: string;
  } | null;
  isFeatured: boolean;
  featuredSortOrder: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function toPublicStoryCard(
  story: Story,
  coverAsset: MediaAsset,
  coverUrl: string,
  vendor: Vendor | null,
  province: (Province & { region?: Region | null }) | null,
): PublicStoryCard {
  return {
    id: story.id,
    slug: story.slug,
    title: story.title,
    excerpt: story.excerpt,
    cover: toPublicImage(coverAsset, coverUrl),
    readingTimeMinutes: calculateReadingTimeMinutes(story.body),
    publishedAt: (story.publishedAt ?? story.createdAt).toISOString(),
    vendor: vendor
      ? {
          id: vendor.id,
          name: vendor.name,
          slug: vendor.slug,
        }
      : null,
    location: province?.region
      ? {
          provinceCode: province.code,
          provinceName: province.name,
          regionCode: province.region.code,
          regionName: province.region.name,
        }
      : null,
  };
}

export function toPublicStoryDetail(
  story: Story,
  coverAsset: MediaAsset,
  coverUrl: string,
  vendor: Vendor | null,
  province: (Province & { region?: Region | null }) | null,
): PublicStoryDetail {
  return {
    ...toPublicStoryCard(story, coverAsset, coverUrl, vendor, province),
    body: story.body,
    bodyFormat: 'MARKDOWN',
  };
}

export function toAdminStorySummary(
  story: Story,
  vendorName: string | null,
  provinceName: string | null,
): AdminStorySummary {
  return {
    id: story.id,
    slug: story.slug,
    title: story.title,
    excerpt: story.excerpt,
    vendorName,
    provinceName,
    isFeatured: story.isFeatured,
    featuredSortOrder: story.featuredSortOrder,
    status: story.status,
    publishedAt: story.publishedAt ? story.publishedAt.toISOString() : null,
    createdAt: story.createdAt.toISOString(),
    updatedAt: story.updatedAt.toISOString(),
  };
}

export function toAdminStoryDetail(
  story: Story,
  coverAsset: MediaAsset,
  coverUrl: string,
  vendor: Vendor | null,
  province: (Province & { region?: Region | null }) | null,
): AdminStoryDetail {
  return {
    id: story.id,
    slug: story.slug,
    title: story.title,
    excerpt: story.excerpt,
    body: story.body,
    coverAssetId: story.coverAssetId,
    coverImage: toPublicImage(coverAsset, coverUrl),
    readingTimeMinutes: calculateReadingTimeMinutes(story.body),
    vendor: vendor ? { id: vendor.id, name: vendor.name, slug: vendor.slug } : null,
    location: province?.region
      ? {
          provinceCode: province.code,
          provinceName: province.name,
          regionCode: province.region.code,
          regionName: province.region.name,
        }
      : null,
    isFeatured: story.isFeatured,
    featuredSortOrder: story.featuredSortOrder,
    status: story.status,
    publishedAt: story.publishedAt ? story.publishedAt.toISOString() : null,
    createdAt: story.createdAt.toISOString(),
    updatedAt: story.updatedAt.toISOString(),
  };
}
