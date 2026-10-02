export const ENTITY_TYPES = [
  'COOPERATIVE', // Hợp tác xã
  'SME', // Doanh nghiệp vừa & nhỏ
  'COOPERATIVE_GROUP', // Tổ hợp tác
  'HOUSEHOLD_BUSINESS', // Hộ kinh doanh cá thể
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export const APPLICATION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'NEED_INFO',
  'RESUBMITTED',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const VENDOR_OPERATIONAL_STATUSES = ['ONBOARDING', 'READY_FOR_SALE', 'OFFLINE'] as const;
export type VendorOperationalStatus = (typeof VENDOR_OPERATIONAL_STATUSES)[number];

export const VENDOR_MEMBERSHIP_ROLES = ['OWNER', 'ADMIN', 'STAFF'] as const;
export type VendorMembershipRole = (typeof VENDOR_MEMBERSHIP_ROLES)[number];

export const VENDOR_MEMBERSHIP_STATUSES = ['ACTIVE', 'SUSPENDED', 'REVOKED'] as const;
export type VendorMembershipStatus = (typeof VENDOR_MEMBERSHIP_STATUSES)[number];

export const DOCUMENT_TYPES = [
  'BUSINESS_LICENSE',
  'TAX_CERTIFICATE',
  'CCCD_FRONT',
  'CCCD_BACK',
  'OCOP_CERTIFICATE',
  'STORE_LOGO',
  'STORE_COVER',
  'OTHER',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];
