import type { paths } from '@repo/api-contract';

/**
 * The paths "Quản lý hiển thị" calls, and no others (plan/09 §3.5).
 *
 * Banners and their pictures go through `admin/banners` and `admin/media`; the
 * featured cooperatives go through `admin/vendors` (DR-0042, user decision of
 * 2026-11-01: a brand is an existing HTX, not a free-form partner).
 *
 * `satisfies Record<string, keyof paths>` keeps a typo a compile error rather
 * than a 404 at runtime.
 */
export const ADMIN_STOREFRONT_ENDPOINTS = {
  BANNERS: '/api/v1/admin/banners',
  BANNER: '/api/v1/admin/banners/{id}',
  BANNER_PUBLICATION: '/api/v1/admin/banners/{id}/publication',
  MEDIA_UPLOADS: '/api/v1/admin/media/uploads',
  MEDIA_CONFIRMATION: '/api/v1/admin/media/{id}/confirmation',
  VENDORS: '/api/v1/admin/vendors',
  VENDOR_FEATURED: '/api/v1/admin/vendors/{id}/featured',
} as const satisfies Record<string, keyof paths>;
