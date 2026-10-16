import type { paths } from '@repo/api-contract';

export const VENDOR_ENDPOINTS = {
  VENDOR_DETAIL: '/api/v1/vendors/{slug}',
  VENDOR_PRODUCTS: '/api/v1/vendors/{slug}/products',
  VENDOR_VOUCHERS: '/api/v1/vendors/{slug}/vouchers',
  VENDOR_COLLECTIONS: '/api/v1/vendors/{slug}/collections',
  VENDOR_COLLECTION_DETAIL: '/api/v1/vendors/{slug}/collections/{collectionSlug}',
  VENDOR_STORY: '/api/v1/vendors/{slug}/story',
  VENDOR_CATEGORIES: '/api/v1/vendors/{slug}/categories',
} as const satisfies Record<string, keyof paths>;
