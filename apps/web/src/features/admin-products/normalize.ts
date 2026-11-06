import type { components } from '@repo/api-contract';

import {
  toProductImageStatus,
  type AdminProductCertification,
  type AdminProductDetail,
  type AdminProductImage,
  type AdminProductImageReview,
  type AdminProductSummary,
  type AdminProductVariant,
} from './types';

/*
 * `openapi-typescript` renders a nullable column as `T | unknown`, which
 * collapses to `unknown`. Every such field is narrowed here, at the one place
 * the response enters the feature, with a runtime check rather than a cast:
 * `as unknown as T` compiles for exactly as long as the two shapes happen to
 * agree, and the day they stop agreeing the difference shows up as a field that
 * is quietly `undefined` on screen (rule 12 §I.3).
 */

type RawSummary = components['schemas']['AdminProductSummaryPageResponseDto']['data'][number];
type RawDetail = components['schemas']['AdminProductDetailResponseDto']['data'];
type RawImageReview =
  components['schemas']['AdminProductImageReviewPageResponseDto']['data'][number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toVariant(raw: RawDetail['variants'][number]): AdminProductVariant {
  return {
    id: raw.id,
    sku: raw.sku,
    name: raw.name,
    priceMinor: raw.priceMinor,
    stockQuantity: raw.stockQuantity,
    currencyCode: raw.currencyCode,
    isDefault: raw.isDefault,
    isActive: raw.isActive,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    netWeightGrams: count(raw.netWeightGrams),
    grossWeightGrams: count(raw.grossWeightGrams),
    lengthCm: count(raw.lengthCm),
    widthCm: count(raw.widthCm),
    heightCm: count(raw.heightCm),
    shelfLifeDays: count(raw.shelfLifeDays),
    packagingSpec: text(raw.packagingSpec),
  };
}

function toImage(raw: RawDetail['images'][number]): AdminProductImage {
  const image = isRecord(raw.image) ? raw.image : null;
  const url = image === null ? null : text(image['url']);

  return {
    id: raw.id,
    assetId: raw.assetId,
    sortOrder: raw.sortOrder,
    altText: text(raw.altText),
    status: toProductImageStatus(raw.status),
    image: url === null || image === null ? null : { url, altText: text(image['altText']) ?? '' },
  };
}

function toCertification(raw: RawDetail['certifications'][number]): AdminProductCertification {
  return {
    ...raw,
    verifiedByUserId: text(raw.verifiedByUserId),
    verifiedAt: text(raw.verifiedAt),
  };
}

export function toAdminProductSummary(raw: RawSummary): AdminProductSummary {
  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    vendorId: raw.vendorId,
    stockQuantity: raw.stockQuantity,
    status: raw.status,
    isFeatured: raw.isFeatured,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    vendorName: text(raw.vendorName),
    categoryName: text(raw.categoryName),
    priceMinor: count(raw.priceMinor),
    starRating: count(raw.starRating),
    packagingSpec: text(raw.packagingSpec),
    lengthCm: count(raw.lengthCm),
    widthCm: count(raw.widthCm),
    heightCm: count(raw.heightCm),
    submittedAt: text(raw.submittedAt),
  };
}

export function toAdminProductDetail(raw: RawDetail): AdminProductDetail {
  return {
    ...raw,
    summary: text(raw.summary),
    description: text(raw.description),
    publishedAt: text(raw.publishedAt),
    variants: raw.variants.map(toVariant),
    images: raw.images.map(toImage),
    certifications: raw.certifications.map(toCertification),
  };
}

export function toAdminProductImageReview(raw: RawImageReview): AdminProductImageReview {
  const image = isRecord(raw.image) ? raw.image : null;
  const url = image === null ? null : text(image['url']);

  return {
    id: raw.id,
    assetId: raw.assetId,
    productId: raw.productId,
    productName: raw.productName,
    productSlug: raw.productSlug,
    vendorId: raw.vendorId,
    vendorName: text(raw.vendorName),
    altText: text(raw.altText),
    status: toProductImageStatus(raw.status),
    createdAt: raw.createdAt,
    image: url === null || image === null ? null : { url, altText: text(image['altText']) ?? '' },
  };
}
