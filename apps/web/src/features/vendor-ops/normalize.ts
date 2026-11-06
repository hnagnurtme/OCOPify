import type {
  BankAccountState,
  BankAccountView,
  PendingBankChange,
  RawAsset,
  RawCertification,
  RawLegalProfile,
  RawProfile,
  RawReview,
  RawTicket,
  RawTicketDetail,
  RawVoucher,
  SupportTicket,
  SupportTicketDetail,
  SupportTicketMessage,
  SupportTicketStatus,
  VendorCertification,
  VendorLegalApplication,
  VendorLegalDocument,
  VendorLegalProfile,
  VendorMediaAsset,
  VendorProfileImage,
  VendorReview,
  VendorSelfProfile,
  VendorVoucher,
} from './types';

/*
 * `openapi-typescript` renders a nullable column as `T | unknown`, which
 * collapses to `unknown`. Every such field is narrowed here, at the one place
 * a response enters the feature, with a runtime check rather than a cast —
 * `as unknown as T` holds only for as long as the two shapes happen to agree,
 * and the day they stop it shows up as a blank on screen (rule 12 §I.3).
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

export function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function flag(value: unknown): boolean {
  return value === true;
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

export function toVoucher(raw: RawVoucher): VendorVoucher {
  return {
    ...raw,
    description: text(raw.description),
    maxDiscountMinor: num(raw.maxDiscountMinor),
    usageLimit: num(raw.usageLimit),
    lockedFields: strings(raw.lockedFields),
  };
}

function toProfileImage(value: unknown): VendorProfileImage | null {
  if (!isRecord(value)) return null;
  const url = text(value['url']);
  const assetId = text(value['assetId']);
  if (url === null || assetId === null) return null;

  return {
    assetId,
    url,
    altText: text(value['altText']) ?? '',
    width: num(value['width']),
    height: num(value['height']),
  };
}

export function toProfile(raw: RawProfile): VendorSelfProfile {
  return {
    ...raw,
    displayName: text(raw.displayName),
    hotline: text(raw.hotline),
    description: text(raw.description),
    addressProvince: text(raw.addressProvince),
    addressDistrict: text(raw.addressDistrict),
    addressWard: text(raw.addressWard),
    addressDetail: text(raw.addressDetail),
    logo: toProfileImage(raw.logo),
    cover: toProfileImage(raw.cover),
    entityType: text(raw.entityType),
    taxId: text(raw.taxId),
    legalRepresentativeName: text(raw.legalRepresentativeName),
    ocopStarRating: num(raw.ocopStarRating),
    isOperating: flag(raw.isOperating),
  };
}

export function toReview(raw: RawReview): VendorReview {
  return {
    ...raw,
    reviewerAvatarUrl: text(raw.reviewerAvatarUrl),
    variantName: text(raw.variantName),
    vendorReply: text(raw.vendorReply),
    vendorReplyAt: text(raw.vendorReplyAt),
  };
}

export function toCertification(raw: RawCertification): VendorCertification {
  return {
    ...raw,
    vendorName: text(raw.vendorName),
    documentUrl: text(raw.documentUrl),
    documentMimeType: text(raw.documentMimeType),
    verifiedAt: text(raw.verifiedAt),
    rejectionReason: text(raw.rejectionReason),
  };
}

export function toTicket(raw: RawTicket): SupportTicket {
  return {
    ...raw,
    productId: text(raw.productId),
    orderRef: text(raw.orderRef),
    resolutionNote: text(raw.resolutionNote),
    resolvedAt: text(raw.resolvedAt),
  };
}

function toTicketMessage(raw: RawTicketDetail['messages'][number]): SupportTicketMessage {
  return { ...raw, authorUserId: text(raw.authorUserId) };
}

export function toTicketDetail(raw: RawTicketDetail): SupportTicketDetail {
  return {
    ...toTicket(raw),
    messages: raw.messages.map(toTicketMessage),
    // The server decides what this caller may do next; a client that recomputed
    // it would be a second copy of the transition table (plan/07 §4.3).
    allowedTransitions: raw.allowedTransitions.filter(
      (value): value is SupportTicketStatus => typeof value === 'string',
    ),
  };
}

export function toMediaAsset(raw: RawAsset): VendorMediaAsset {
  const publicUrl = text(raw.publicUrl);
  const signedUrl = text(raw.signedUrl);

  return {
    id: raw.id,
    storageKey: raw.storageKey,
    originalFileName: raw.originalFileName,
    mimeType: raw.mimeType,
    sizeBytes: raw.sizeBytes,
    width: num(raw.width),
    height: num(raw.height),
    visibility: raw.visibility,
    status: raw.status,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...(publicUrl === null ? {} : { publicUrl }),
    ...(signedUrl === null ? {} : { signedUrl }),
  };
}

/* ── Bank account ──────────────────────────────────────────────────────── */

export function toBankAccountView(value: unknown): BankAccountView | null {
  if (!isRecord(value)) return null;
  const bankCode = text(value['bankCode']);
  const accountNumberMasked = text(value['accountNumberMasked']);
  const accountHolder = text(value['accountHolder']);
  if (bankCode === null || accountNumberMasked === null || accountHolder === null) return null;

  const bankName = text(value['bankName']) ?? bankCode;
  return {
    bankCode,
    bankName,
    bankShortName: text(value['bankShortName']) ?? bankName,
    accountNumberMasked,
    accountHolder,
    activatedAt: text(value['activatedAt']) ?? '',
  };
}

export function toPendingBankChange(value: unknown): PendingBankChange | null {
  if (!isRecord(value)) return null;
  const account = toBankAccountView({ ...value, activatedAt: '' });
  const expiresAt = text(value['expiresAt']);
  if (account === null || expiresAt === null) return null;

  return {
    bankCode: account.bankCode,
    bankName: account.bankName,
    bankShortName: account.bankShortName,
    accountNumberMasked: account.accountNumberMasked,
    accountHolder: account.accountHolder,
    expiresAt,
    otpExpiresAt: text(value['otpExpiresAt']),
    resendAvailableAt: text(value['resendAvailableAt']),
    deliveryHint: text(value['deliveryHint']) ?? '',
  };
}

export function toBankAccountState(raw: { active: unknown; pending: unknown }): BankAccountState {
  return { active: toBankAccountView(raw.active), pending: toPendingBankChange(raw.pending) };
}

const LEGAL_DOCUMENT_TYPES: readonly VendorLegalDocument['documentType'][] = [
  'BUSINESS_LICENSE',
  'CCCD_FRONT',
  'CCCD_BACK',
];

function toLegalApplication(value: unknown): VendorLegalApplication | null {
  if (!isRecord(value)) return null;
  const id = text(value['id']);
  if (id === null) return null;
  return {
    id,
    entityType: text(value['entityType']) ?? '',
    legalName: text(value['legalName']) ?? '',
    taxId: text(value['taxId']) ?? '',
    hotline: text(value['hotline']) ?? '',
    legalRepName: text(value['legalRepName']) ?? '',
    legalRepCccd: text(value['legalRepCccd']) ?? '',
    addressProvince: text(value['addressProvince']) ?? '',
    addressWard: text(value['addressWard']) ?? '',
    addressDetail: text(value['addressDetail']) ?? '',
    reviewedAt: text(value['reviewedAt']),
  };
}

export function toLegalProfile(raw: RawLegalProfile): VendorLegalProfile {
  const documents: VendorLegalDocument[] = [];
  for (const item of raw.documents) {
    const type = LEGAL_DOCUMENT_TYPES.find((candidate) => candidate === item.documentType);
    if (type === undefined) continue;
    documents.push({
      id: item.id,
      documentType: type,
      fileName: item.fileName,
      mimeType: item.mimeType,
      signedUrl: text(item.signedUrl),
    });
  }
  return { application: toLegalApplication(raw.application), documents };
}
