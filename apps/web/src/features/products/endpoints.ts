import type { paths } from '@repo/api-contract';

export const PRODUCT_ENDPOINTS = {
  PRODUCT_DETAIL: '/api/v1/products/{slug}',
  PRODUCT_REVIEWS: '/api/v1/products/{slug}/reviews',
  VENDOR_DETAIL: '/api/v1/vendors/{slug}',
  VENDOR_PRODUCTS: '/api/v1/vendors/{slug}/products',
} as const satisfies Record<string, keyof paths>;
