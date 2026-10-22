import type { paths } from '@repo/api-contract';

/**
 * Every path the shop's self-serve surface talks to.
 *
 * `satisfies Record<string, keyof paths>` is what keeps a typo here a compile
 * error rather than a 404 at runtime — the same guard
 * `features/vendor-catalog/endpoints.ts` uses.
 */
export const VENDOR_OPS_ENDPOINTS = {
  VOUCHERS: '/api/v1/vendor/vouchers',
  VOUCHER: '/api/v1/vendor/vouchers/{id}',
  VOUCHER_ACTIVATION: '/api/v1/vendor/vouchers/{id}/activation',

  PROFILE: '/api/v1/vendor/profile',

  REVIEWS: '/api/v1/vendor/reviews',
  REVIEW_REPLY: '/api/v1/vendor/reviews/{id}/reply',

  CERTIFICATIONS: '/api/v1/vendor/certifications',
  CERTIFICATION: '/api/v1/vendor/certifications/{id}',
  CERTIFICATION_SUBMISSION: '/api/v1/vendor/certifications/{id}/submission',

  ADMIN_CERTIFICATIONS: '/api/v1/admin/vendor-certifications',
  ADMIN_CERTIFICATION_VERIFICATION: '/api/v1/admin/vendor-certifications/{id}/verification',

  SUPPORT_TICKETS: '/api/v1/vendor/support-tickets',
  SUPPORT_TICKET: '/api/v1/vendor/support-tickets/{id}',
  SUPPORT_TICKET_MESSAGES: '/api/v1/vendor/support-tickets/{id}/messages',
  SUPPORT_TICKET_STATUS: '/api/v1/vendor/support-tickets/{id}/status',

  MEDIA_UPLOADS: '/api/v1/vendor/media/uploads',
  MEDIA_CONFIRMATION: '/api/v1/vendor/media/{id}/confirmation',
} as const satisfies Record<string, keyof paths>;
