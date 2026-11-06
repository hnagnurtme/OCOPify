import type { components } from '@repo/api-contract';

import {
  IMAGE_REVIEW_STATUSES,
  PRODUCT_REJECTION_REASON_CODES,
  type ProductRejection,
  type ProductRejectionReasonCode,
  type VendorProductCertification,
  type VendorProductDetail,
  type VendorProductImage,
  type VendorProductSummary,
  type VendorProductThumbnail,
  type VendorProductVariant,
} from './types';

/*
 * `openapi-typescript` renders a nullable column as `T | unknown`, which
 * collapses to `unknown`. Every such field is narrowed here, at the one place
 * the response enters the feature, with a runtime check rather than a cast:
 * `as unknown as T` compiles for exactly as long as the two shapes happen to
 * agree, and the day they stop agreeing the difference shows up as a field that
 * is quietly `undefined` on screen (rule 12 §I.3).
 */

type RawSummary = components['schemas']['VendorProductSummaryPageResponseDto']['data'][number];
type RawDetail = components['schemas']['AdminProductDetailResponseDto']['data'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function flag(value: unknown): boolean {
  return value === true;
}

/** `null` when the payload is not a variant at all — a missing default variant. */
export function toVariant(value: unknown): VendorProductVariant | null {
  if (!isRecord(value)) return null;

  const id = text(value['id']);
  const sku = text(value['sku']);
  const priceMinor = count(value['priceMinor']);
  const stockQuantity = count(value['stockQuantity']);
  if (id === null || sku === null || priceMinor === null || stockQuantity === null) return null;

  return {
    id,
    sku,
    name: text(value['name']) ?? '',
    priceMinor,
    stockQuantity,
    currencyCode: text(value['currencyCode']) ?? 'VND',
    isDefault: flag(value['isDefault']),
    isActive: flag(value['isActive']),
    netWeightGrams: count(value['netWeightGrams']),
    grossWeightGrams: count(value['grossWeightGrams']),
    lengthCm: count(value['lengthCm']),
    widthCm: count(value['widthCm']),
    heightCm: count(value['heightCm']),
    shelfLifeDays: count(value['shelfLifeDays']),
    packagingSpec: text(value['packagingSpec']),
    createdAt: text(value['createdAt']) ?? '',
    updatedAt: text(value['updatedAt']) ?? '',
  };
}

function toImage(raw: RawDetail['images'][number]): VendorProductImage {
  const image = isRecord(raw.image) ? raw.image : null;
  const url = image === null ? null : text(image['url']);

  return {
    id: raw.id,
    assetId: raw.assetId,
    sortOrder: raw.sortOrder,
    altText: text(raw.altText),
    status: IMAGE_REVIEW_STATUSES.find((candidate) => candidate === raw.status) ?? null,
    image: url === null || image === null ? null : { url, altText: text(image['altText']) ?? '' },
  };
}

function toCertification(raw: RawDetail['certifications'][number]): VendorProductCertification {
  return {
    id: raw.id,
    starRating: raw.starRating,
    certificateNumber: raw.certificateNumber,
    issuingAuthority: raw.issuingAuthority,
    issuedAt: raw.issuedAt,
    expiresAt: raw.expiresAt,
    documentAssetId: raw.documentAssetId,
    documentUrl: text(raw.documentUrl),
    status: raw.status,
    isCurrent: raw.isCurrent,
    verifiedByUserId: text(raw.verifiedByUserId),
    verifiedAt: text(raw.verifiedAt),
    createdAt: raw.createdAt,
  };
}

/** `null` whenever the product has no picture, or the payload carries no url. */
function toThumbnail(value: unknown): VendorProductThumbnail | null {
  if (!isRecord(value)) return null;

  const url = text(value['url']);
  if (url === null) return null;

  return {
    url,
    altText: text(value['altText']) ?? '',
    width: count(value['width']),
    height: count(value['height']),
  };
}

function toRejectionCode(value: unknown): ProductRejectionReasonCode | null {
  return PRODUCT_REJECTION_REASON_CODES.find((code) => code === value) ?? null;
}

/**
 * `null` unless the payload carries a date and at least one code this build
 * knows. A code added on the server before the frontend learns it is dropped
 * rather than printed raw; a refusal left with no known code is not shown as
 * an empty list of reasons.
 */
export function toRejection(value: unknown): ProductRejection | null {
  if (!isRecord(value)) return null;

  const rejectedAt = text(value['rejectedAt']);
  const rawCodes = value['reasonCodes'];
  if (rejectedAt === null || !Array.isArray(rawCodes)) return null;

  const reasonCodes: ProductRejectionReasonCode[] = [];
  for (const entry of rawCodes) {
    const code = toRejectionCode(entry);
    if (code !== null && !reasonCodes.includes(code)) reasonCodes.push(code);
  }
  if (reasonCodes.length === 0) return null;

  return { reasonCodes, note: text(value['note']), rejectedAt };
}

export function toVendorProductSummary(raw: RawSummary): VendorProductSummary {
  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    status: raw.status,
    categoryId: raw.categoryId,
    originProvinceId: raw.originProvinceId,
    availableStock: raw.availableStock,
    variantCount: raw.variantCount,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    summary: text(raw.summary),
    ocopStarRating: count(raw.ocopStarRating),
    certificationExpiresAt: text(raw.certificationExpiresAt),
    minPriceMinor: count(raw.minPriceMinor),
    publishedAt: text(raw.publishedAt),
    defaultVariant: toVariant(raw.defaultVariant),
    primaryImage: toThumbnail(raw.primaryImage),
    rejection: toRejection(raw.rejection),
  };
}

export function toVendorProductDetail(raw: RawDetail): VendorProductDetail {
  const variants: VendorProductVariant[] = [];
  for (const entry of raw.variants) {
    const variant = toVariant(entry);
    if (variant !== null) variants.push(variant);
  }

  return {
    ...raw,
    summary: text(raw.summary),
    description: text(raw.description),
    publishedAt: text(raw.publishedAt),
    variants,
    images: raw.images.map(toImage),
    certifications: raw.certifications.map(toCertification),
    rejection: toRejection(raw.rejection),
  };
}
