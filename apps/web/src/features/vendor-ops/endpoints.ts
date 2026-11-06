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
  PROFILE_LEGAL: '/api/v1/vendor/profile/legal',

  BANK_ACCOUNT: '/api/v1/vendor/bank-account',
  BANK_CHANGE_REQUEST: '/api/v1/vendor/bank-account/change-request',
  BANK_CHANGE_OTP: '/api/v1/vendor/bank-account/change-request/otp',
  BANK_CHANGE_VERIFICATION: '/api/v1/vendor/bank-account/change-request/verification',
  BANKS: '/api/v1/banks',

  REVIEWS: '/api/v1/vendor/reviews',
  REVIEW_REPLY: '/api/v1/vendor/reviews/{id}/reply',

  CERTIFICATIONS: '/api/v1/vendor/certifications',
  CERTIFICATION: '/api/v1/vendor/certifications/{id}',
  CERTIFICATION_SUBMISSION: '/api/v1/vendor/certifications/{id}/submission',

  /** The OCOP star certificates of the shop's products (DR-0054). */
  OCOP_CERTIFICATIONS: '/api/v1/vendor/product-certifications',
  OCOP_CERTIFICATION_RENEWAL: '/api/v1/vendor/product-certifications/{id}/renewal',
  OCOP_CERTIFICATION_RESUBMISSION: '/api/v1/vendor/product-certifications/{id}/resubmission',

  ADMIN_CERTIFICATIONS: '/api/v1/admin/vendor-certifications',
  ADMIN_CERTIFICATION_VERIFICATION: '/api/v1/admin/vendor-certifications/{id}/verification',

  SUPPORT_TICKETS: '/api/v1/vendor/support-tickets',
  SUPPORT_TICKET: '/api/v1/vendor/support-tickets/{id}',
  SUPPORT_TICKET_MESSAGES: '/api/v1/vendor/support-tickets/{id}/messages',
  SUPPORT_TICKET_STATUS: '/api/v1/vendor/support-tickets/{id}/status',

  MEDIA_UPLOADS: '/api/v1/vendor/media/uploads',
  MEDIA_CONFIRMATION: '/api/v1/vendor/media/{id}/confirmation',
} as const satisfies Record<string, keyof paths>;
