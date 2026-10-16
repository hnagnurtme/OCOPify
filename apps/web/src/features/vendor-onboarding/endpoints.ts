import type { paths } from '@repo/api-contract';

/**
 * Paths exactly as the contract spells them, placeholders included: the client's
 * `buildUrl` substitutes `{id}` from `params`, so an endpoint stays a literal
 * `keyof paths` and a renamed route is a build error rather than a 404 a user
 * finds.
 */
export const VENDOR_APPLICATION_ENDPOINTS = {
  CREATE: '/api/v1/vendor-applications',
  ME: '/api/v1/vendor-applications/me',
  UPDATE: '/api/v1/vendor-applications/{id}',
  SUBMIT: '/api/v1/vendor-applications/{id}/submit',
  WITHDRAW: '/api/v1/vendor-applications/{id}/withdraw',
  PRESIGNED_URL: '/api/v1/vendor-applications/{id}/documents/presigned-url',
  CONFIRM_DOCUMENT: '/api/v1/vendor-applications/{id}/documents/confirm',
  DELETE_DOCUMENT: '/api/v1/vendor-applications/{id}/documents/{docId}',
  PRODUCTS: '/api/v1/vendor-applications/{id}/products',
  PRODUCT: '/api/v1/vendor-applications/{id}/products/{productId}',
} as const satisfies Record<string, keyof paths>;

export const ADMIN_APPLICATION_ENDPOINTS = {
  LIST: '/api/v1/admin/vendor-applications',
  DETAIL: '/api/v1/admin/vendor-applications/{id}',
  REQUEST_INFO: '/api/v1/admin/vendor-applications/{id}/request-info',
  REJECT: '/api/v1/admin/vendor-applications/{id}/reject',
  ACCEPT: '/api/v1/admin/vendor-applications/{id}/accept',
} as const satisfies Record<string, keyof paths>;
