import type { components } from '@repo/api-contract';

/*
 * Every shape starts at the generated contract. The one thing restated is
 * nullability: `openapi-typescript` renders a nullable column as `T | unknown`,
 * which collapses to `unknown`, so those keys are re-declared with `Omit` —
 * the same approach `features/vendor-catalog/types.ts` takes, and the reason
 * no `as` appears in this feature (rule 12 §I.3).
 */

export type RawVoucher = components['schemas']['VendorVoucherDetailResponseDto']['data'];

export interface VendorVoucher extends Omit<
  RawVoucher,
  'description' | 'maxDiscountMinor' | 'usageLimit'
> {
  description: string | null;
  maxDiscountMinor: number | null;
  usageLimit: number | null;
}

export type VoucherStatus = RawVoucher['status'];
export type VoucherDiscountType = RawVoucher['discountType'];

export const VOUCHER_STATUSES = [
  'RUNNING',
  'SCHEDULED',
  'PAUSED',
  'EXHAUSTED',
  'EXPIRED',
] as const satisfies readonly VoucherStatus[];

export interface VendorVoucherList {
  items: VendorVoucher[];
  meta: components['schemas']['VendorVoucherPageResponseDto']['meta'];
}

export interface VendorVoucherQuery {
  page: number;
  limit: number;
  sortBy: 'createdAt' | 'expiresAt' | 'code' | 'usedCount';
  sortOrder: 'asc' | 'desc';
  status?: VoucherStatus | undefined;
  search?: string | undefined;
}

/* ── Profile ───────────────────────────────────────────────────────────── */

export type RawProfile = components['schemas']['VendorSelfProfileResponseDto']['data'];

/**
 * Declared rather than derived: the contract renders `logo` as nullable, so
 * `NonNullable<RawProfile['logo']>` collapses to `{}` and would type every
 * field away. `normalize.ts` is what checks the shape at runtime.
 */
export interface VendorProfileImage {
  assetId: string;
  url: string;
  altText: string;
  width: number | null;
  height: number | null;
}

export interface VendorSelfProfile extends Omit<
  RawProfile,
  | 'displayName'
  | 'hotline'
  | 'description'
  | 'addressProvince'
  | 'addressDistrict'
  | 'addressWard'
  | 'addressDetail'
  | 'logo'
  | 'cover'
  | 'entityType'
  | 'taxId'
  | 'legalRepresentativeName'
  | 'ocopStarRating'
> {
  displayName: string | null;
  hotline: string | null;
  description: string | null;
  addressProvince: string | null;
  addressDistrict: string | null;
  addressWard: string | null;
  addressDetail: string | null;
  logo: VendorProfileImage | null;
  cover: VendorProfileImage | null;
  entityType: string | null;
  taxId: string | null;
  legalRepresentativeName: string | null;
  ocopStarRating: number | null;
}

/* ── Reviews ───────────────────────────────────────────────────────────── */

export type RawReview = components['schemas']['VendorReviewsResponseDto']['data'][number];

export interface VendorReview extends Omit<
  RawReview,
  'reviewerAvatarUrl' | 'vendorReply' | 'vendorReplyAt' | 'variantName'
> {
  reviewerAvatarUrl: string | null;
  vendorReply: string | null;
  vendorReplyAt: string | null;
  variantName: string | null;
}

export interface VendorReviewList {
  items: VendorReview[];
  meta: components['schemas']['VendorReviewsResponseDto']['meta'];
}

export type ReviewReplyFilter = 'all' | 'unanswered' | 'answered';

/* ── Certifications ────────────────────────────────────────────────────── */

export type RawCertification = components['schemas']['VendorCertificationResponseDto']['data'];

export interface VendorCertification extends Omit<
  RawCertification,
  'vendorName' | 'documentUrl' | 'documentMimeType' | 'verifiedAt' | 'rejectionReason'
> {
  vendorName: string | null;
  documentUrl: string | null;
  documentMimeType: string | null;
  verifiedAt: string | null;
  rejectionReason: string | null;
}

export type CertificationStatus = RawCertification['status'];
export type CertificationType = RawCertification['certificationType'];
export type CertificationValidityState = RawCertification['validityState'];

export const CERTIFICATION_TYPES = [
  'FOOD_SAFETY',
  'ORGANIC',
  'VIETGAP',
  'HACCP',
  'ISO',
  'OTHER',
] as const satisfies readonly CertificationType[];

export const ADMIN_CERTIFICATION_TABS = [
  'PENDING',
  'VERIFIED',
  'REJECTED',
  'REVOKED',
] as const satisfies readonly CertificationStatus[];

export type AdminCertificationTab = (typeof ADMIN_CERTIFICATION_TABS)[number];

export interface VendorCertificationList {
  items: VendorCertification[];
  meta: components['schemas']['VendorCertificationPageResponseDto']['meta'];
}

/* ── OCOP star certificates (DR-0054) ──────────────────────────────────── */

export type OcopCertification =
  components['schemas']['VendorProductCertificationPageResponseDto']['data'][number];

export type OcopCertificationStats =
  components['schemas']['VendorProductCertificationPageResponseDto']['meta']['stats'];

export interface OcopCertificationList {
  items: OcopCertification[];
  stats: OcopCertificationStats;
}

export type OcopRenewalBody = components['schemas']['RenewProductCertificationDto'];

/* ── Support tickets ───────────────────────────────────────────────────── */

export type RawTicket = components['schemas']['SupportTicketPageResponseDto']['data'][number];
export type RawTicketDetail = components['schemas']['SupportTicketDetailResponseDto']['data'];

export interface SupportTicket extends Omit<
  RawTicket,
  'productId' | 'orderRef' | 'resolutionNote' | 'resolvedAt'
> {
  productId: string | null;
  orderRef: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
}

export interface SupportTicketMessage extends Omit<
  RawTicketDetail['messages'][number],
  'authorUserId'
> {
  authorUserId: string | null;
}

export interface SupportTicketDetail extends SupportTicket {
  messages: SupportTicketMessage[];
  allowedTransitions: SupportTicketStatus[];
}

export type SupportTicketStatus = RawTicket['status'];
export type SupportTicketCategory = RawTicket['category'];

export interface SupportTicketList {
  items: SupportTicket[];
  meta: components['schemas']['SupportTicketPageResponseDto']['meta'];
}

/** The two after-sales tabs, each a set of categories (plan/07 §4.4). */
export const TICKET_TAB_CATEGORIES = {
  complaints: ['COMPLAINT'],
  returns: ['RETURN', 'RTO'],
} as const satisfies Record<string, readonly SupportTicketCategory[]>;

/* ── Bank account (DR-0053) ─────────────────────────────────────────────── */

export type RawBankAccountState =
  components['schemas']['VendorBankAccountStateResponseDto']['data'];
export type RawPendingBankChange = components['schemas']['PendingChangeViewResponseDto']['data'];
export type RawBankActive = components['schemas']['VendorBankAccountActiveResponseDto']['data'];
export type BankSummary = components['schemas']['BankSummaryListResponseDto']['data'][number];
export type RequestBankChangeBody = components['schemas']['RequestBankChangeDto'];

/** The account as the server shows it: the number is only ever `••••` and four digits. */
export interface BankAccountView {
  bankCode: string;
  bankName: string;
  bankShortName: string;
  accountNumberMasked: string;
  accountHolder: string;
  activatedAt: string;
}

/**
 * A change waiting for its code. `otpExpiresAt` is `null` once the code has
 * lapsed while the request is still open; `resendAvailableAt` is `null` when
 * a resend is allowed now.
 */
export interface PendingBankChange {
  bankCode: string;
  bankName: string;
  bankShortName: string;
  accountNumberMasked: string;
  accountHolder: string;
  expiresAt: string;
  otpExpiresAt: string | null;
  resendAvailableAt: string | null;
  deliveryHint: string;
}

export interface BankAccountState {
  active: BankAccountView | null;
  pending: PendingBankChange | null;
}

/* ── Media ─────────────────────────────────────────────────────────────── */

export type VendorMediaPurpose =
  'STORE_LOGO' | 'STORE_COVER' | 'PRODUCT_IMAGE' | 'CERTIFICATION_DOCUMENT';

export type RawAsset = components['schemas']['MediaAssetResponseResponseDto']['data'];

export interface VendorMediaAsset {
  id: string;
  storageKey: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  visibility: string;
  status: string;
  publicUrl?: string | undefined;
  /** Short-lived, and the only way a private document is ever readable. */
  signedUrl?: string | undefined;
  createdAt: string;
  updatedAt: string;
}

/* ── Legal profile ─────────────────────────────────────────────────────── */

export type RawLegalProfile = components['schemas']['VendorLegalProfileResponseDto']['data'];

export type VendorLegalDocumentType = 'BUSINESS_LICENSE' | 'CCCD_FRONT' | 'CCCD_BACK';

export interface VendorLegalDocument {
  id: string;
  documentType: VendorLegalDocumentType;
  fileName: string;
  mimeType: string;
  signedUrl: string | null;
}

/** The legal half of the accepted application, or `null` when the shop has none. */
export interface VendorLegalApplication {
  id: string;
  entityType: string;
  legalName: string;
  taxId: string;
  hotline: string;
  legalRepName: string;
  /** Masked by the server. */
  legalRepCccd: string;
  addressProvince: string;
  addressWard: string;
  addressDetail: string;
  reviewedAt: string | null;
}

export interface VendorLegalProfile {
  application: VendorLegalApplication | null;
  documents: VendorLegalDocument[];
}
