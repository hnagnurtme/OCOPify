import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

import { BannerTargetSchema } from './dto/create-banner.dto.js';

export const PublicImageSchema = z.object({
  url: z.string(),
  altText: z.string(),
  width: z.union([z.number(), z.null()]),
  height: z.union([z.number(), z.null()]),
});

/* ==========================================================================
   Banners Responses
   ========================================================================== */

export const PublicBannerCardSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  desktopImage: PublicImageSchema,
  mobileImage: z.union([PublicImageSchema, z.null()]),
  cta: z.union([BannerTargetSchema, z.null()]),
  sortOrder: z.number(),
});

export const AdminBannerSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  desktopImage: PublicImageSchema,
  placement: z.literal('HOME_HERO'),
  startsAt: z.string(),
  endsAt: z.union([z.string(), z.null()]),
  sortOrder: z.number(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  publishedAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const AdminBannerDetailSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  desktopAssetId: z.string(),
  mobileAssetId: z.union([z.string(), z.null()]),
  desktopImage: PublicImageSchema,
  mobileImage: z.union([PublicImageSchema, z.null()]),
  cta: z.union([BannerTargetSchema, z.null()]),
  placement: z.literal('HOME_HERO'),
  startsAt: z.string(),
  endsAt: z.union([z.string(), z.null()]),
  sortOrder: z.number(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  publishedAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/* ==========================================================================
   Stories Responses
   ========================================================================== */

export const PublicStoryVendorSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
});

export const PublicStoryLocationSchema = z.object({
  provinceCode: z.string(),
  provinceName: z.string(),
  regionCode: z.string(),
  regionName: z.string(),
});

export const PublicStoryCardSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  cover: PublicImageSchema,
  readingTimeMinutes: z.number(),
  publishedAt: z.string(),
  vendor: z.union([PublicStoryVendorSchema, z.null()]),
  location: z.union([PublicStoryLocationSchema, z.null()]),
});

export const PublicStoryDetailSchema = PublicStoryCardSchema.extend({
  body: z.string(),
  bodyFormat: z.literal('MARKDOWN'),
});

export const AdminStorySummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  vendorName: z.union([z.string(), z.null()]),
  provinceName: z.union([z.string(), z.null()]),
  isFeatured: z.boolean(),
  featuredSortOrder: z.number(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  publishedAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const AdminStoryDetailSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  excerpt: z.string(),
  body: z.string(),
  coverAssetId: z.string(),
  coverImage: PublicImageSchema,
  readingTimeMinutes: z.number(),
  vendor: z.union([PublicStoryVendorSchema, z.null()]),
  location: z.union([PublicStoryLocationSchema, z.null()]),
  isFeatured: z.boolean(),
  featuredSortOrder: z.number(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  publishedAt: z.union([z.string(), z.null()]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/* ==========================================================================
   Envelope DTOs cho OpenAPI Contract
   ========================================================================== */

export class PublicBannersResponseDto extends createZodDto(
  z.object({
    data: z.array(PublicBannerCardSchema),
  }),
) {}

export class AdminBannersPageResponseDto extends createZodDto(
  z.object({
    data: z.array(AdminBannerSummarySchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class AdminBannerDetailResponseDto extends createZodDto(
  z.object({
    data: AdminBannerDetailSchema,
  }),
) {}

export class PublicStoriesPageResponseDto extends createZodDto(
  z.object({
    data: z.array(PublicStoryCardSchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class PublicStoryDetailResponseDto extends createZodDto(
  z.object({
    data: PublicStoryDetailSchema,
  }),
) {}

export class AdminStoriesPageResponseDto extends createZodDto(
  z.object({
    data: z.array(AdminStorySummarySchema),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      totalPages: z.number().int(),
    }),
  }),
) {}

export class AdminStoryDetailResponseDto extends createZodDto(
  z.object({
    data: AdminStoryDetailSchema,
  }),
) {}
