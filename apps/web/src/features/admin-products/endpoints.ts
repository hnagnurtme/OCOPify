import type { paths } from '@repo/api-contract';

/**
 * The platform-facing half of the product module, narrowed to the paths
 * this screen uses. The other seven admin endpoints (variants, images,
 * certifications, verification) are absent on purpose: moderation reads those
 * three regions and never writes them, and a path that is not in this map
 * cannot grow a caller by accident (DR-0016, DR-0018).
 *
 * `satisfies Record<string, keyof paths>` is what keeps a typo here a compile
 * error rather than a 404 at runtime.
 */
export const ADMIN_PRODUCT_ENDPOINTS = {
  PRODUCTS: '/api/v1/admin/products',
  PRODUCT: '/api/v1/admin/products/{id}',
  PUBLICATION: '/api/v1/admin/products/{id}/publication',
  /** "Từ chối sản phẩm" with stored reasons — Q37. */
  REJECTION: '/api/v1/admin/products/{id}/rejection',
  /** The image queue — `?status=` defaults to PENDING on the server (DR-0055). */
  IMAGES: '/api/v1/admin/product-images',
  IMAGE_APPROVAL: '/api/v1/admin/product-images/{id}/approval',
  /** No body: Q67 keeps no reason for a refused image. */
  IMAGE_REJECTION: '/api/v1/admin/product-images/{id}/rejection',
} as const satisfies Record<string, keyof paths>;
