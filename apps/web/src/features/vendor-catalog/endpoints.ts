import type { paths } from '@repo/api-contract';

/**
 * The vendor-facing half of the product module. Eleven endpoints are live; the
 * two that are not (`PUT .../images`, `POST .../certifications`) are absent
 * from this map on purpose, so no screen can grow a path to them by accident
 * (DR-0012, `docs/ai/LANES.md` §3 Q18).
 *
 * `satisfies Record<string, keyof paths>` is what keeps a typo here a compile
 * error rather than a 404 at runtime.
 */
export const VENDOR_CATALOG_ENDPOINTS = {
  PRODUCTS: '/api/v1/vendor/products',
  PRODUCT: '/api/v1/vendor/products/{id}',
  /** Same document, read by the moderation desk on `/admin/products/:id` (DR-0050). */
  ADMIN_PRODUCT: '/api/v1/admin/products/{id}',
  PRODUCT_VARIANTS: '/api/v1/vendor/products/{id}/variants',
  VARIANT: '/api/v1/vendor/product-variants/{id}',
  VARIANT_STOCK: '/api/v1/vendor/product-variants/{id}/stock',
  SUBMISSION: '/api/v1/vendor/products/{id}/submission',
  PUBLICATION: '/api/v1/vendor/products/{id}/publication',
  CERTIFICATIONS: '/api/v1/vendor/product-certifications',
  CATEGORIES: '/api/v1/categories',
  PROVINCES: '/api/v1/provinces',
} as const satisfies Record<string, keyof paths>;
