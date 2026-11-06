import type { paths } from '@repo/api-contract';

/**
 * The vendor-facing half of the product module. The album and the declaration
 * of a new certificate went live with DR-0055; the photos wait for the
 * platform's review and the certificate for its verification.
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
  PRODUCT_IMAGES: '/api/v1/vendor/products/{id}/images',
  PRODUCT_IMAGE: '/api/v1/vendor/product-images/{id}',
  PRODUCT_IMAGE_ORDER: '/api/v1/vendor/products/{id}/image-order',
  /** A new, unverified certificate; a product that has one renews instead (Q69). */
  PRODUCT_CERTIFICATION_DECLARATION: '/api/v1/vendor/products/{id}/certifications',
  CERTIFICATIONS: '/api/v1/vendor/product-certifications',
  CATEGORIES: '/api/v1/categories',
  PROVINCES: '/api/v1/provinces',
} as const satisfies Record<string, keyof paths>;
