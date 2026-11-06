import type { components } from '@repo/api-contract';
import { PRODUCT_STATUSES, type ProductStatus } from '@repo/shared-types';

/*
 * Every shape below starts at the generated contract. The one thing that has to
 * be restated is nullability: `openapi-typescript` renders a nullable column as
 * `T | unknown`, and `T | unknown` collapses to `unknown`, so `vendorName`
 * arrives unusable. The fix is the one `features/vendor-catalog/types.ts`
 * already uses — `Omit` the widened keys and declare them `T | null` — rather
 * than a cast at every read site, which is how `as` gets into a feature.
 */

type RawSummary = components['schemas']['AdminProductSummaryPageResponseDto']['data'][number];
type RawListMeta = components['schemas']['AdminProductSummaryPageResponseDto']['meta'];
type RawDetail = components['schemas']['AdminProductDetailResponseDto']['data'];
type RawVariant = RawDetail['variants'][number];
type RawImage = RawDetail['images'][number];
type RawCertification = RawDetail['certifications'][number];

/** The seven packaging columns migration `0019` added, all nullable. */
export interface VariantPackaging {
  netWeightGrams: number | null;
  grossWeightGrams: number | null;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  shelfLifeDays: number | null;
  packagingSpec: string | null;
}

export type AdminProductVariant = Omit<RawVariant, keyof VariantPackaging> & VariantPackaging;

/**
 * Moderation state of a product image (DR-0055). `VERIFIED` is a certificate
 * word that the shared enum also carries; for an image it reads like `PUBLISHED`.
 */
export const PRODUCT_IMAGE_STATUSES = ['PENDING', 'VERIFIED', 'PUBLISHED', 'REJECTED'] as const;
export type ProductImageStatus = (typeof PRODUCT_IMAGE_STATUSES)[number];

/** Narrows the contract's `... | unknown` status once; unknown stays `null`. */
export function toProductImageStatus(value: unknown): ProductImageStatus | null {
  return PRODUCT_IMAGE_STATUSES.find((candidate) => candidate === value) ?? null;
}

export interface AdminProductImage extends Omit<RawImage, 'altText' | 'image' | 'status'> {
  altText: string | null;
  status: ProductImageStatus | null;
  image: { url: string; altText: string } | null;
}

export interface AdminProductCertification extends Omit<
  RawCertification,
  'verifiedByUserId' | 'verifiedAt'
> {
  verifiedByUserId: string | null;
  verifiedAt: string | null;
}

export interface AdminProductSummary extends Omit<
  RawSummary,
  | 'vendorName'
  | 'categoryName'
  | 'priceMinor'
  | 'starRating'
  | 'packagingSpec'
  | 'lengthCm'
  | 'widthCm'
  | 'heightCm'
  | 'submittedAt'
> {
  vendorName: string | null;
  categoryName: string | null;
  priceMinor: number | null;
  starRating: number | null;
  /** The default variant's packaging — Figma `396:17922` "Quy cách". */
  packagingSpec: string | null;
  /** The default variant's box, in centimetres — Figma "Kích thước". */
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  /** When the shop last sent it to review — DR-0042 §2 "Ngày đăng". */
  submittedAt: string | null;
}

export interface AdminProductDetail extends Omit<
  RawDetail,
  'summary' | 'description' | 'publishedAt' | 'variants' | 'images' | 'certifications'
> {
  summary: string | null;
  description: string | null;
  publishedAt: string | null;
  variants: AdminProductVariant[];
  images: AdminProductImage[];
  certifications: AdminProductCertification[];
}

export interface AdminProductList {
  items: AdminProductSummary[];
  meta: RawListMeta;
}

/** The admin `PATCH` body. `isFeatured` and `featuredSortOrder` live only here. */
export type UpdateAdminProductBody = components['schemas']['UpdateProductDto'];

/**
 * `status` crosses the wire as a bare `string` (the response schema declares it
 * that way), so it is narrowed once, here, against the enum `shared-types`
 * exports. Returning `null` for an unknown value rather than casting means a
 * status the frontend has never heard of prints as unknown instead of being
 * silently treated as a draft.
 */
export function toProductStatus(value: string): ProductStatus | null {
  return PRODUCT_STATUSES.find((candidate) => candidate === value) ?? null;
}

/**
 * The five fields `QueryAdminProductsSchema` allow-lists for `sortBy`. A column
 * whose `id` is not in here is a 422 the first time somebody clicks its header
 * (rule 11 §D8), which is why the column ids on this screen are API field names
 * rather than display names.
 */
export const ADMIN_PRODUCT_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'name',
  'stockQuantity',
  'priceMinor',
] as const;
export type AdminProductSortField = (typeof ADMIN_PRODUCT_SORT_FIELDS)[number];

export function isAdminProductSortField(value: string): value is AdminProductSortField {
  return ADMIN_PRODUCT_SORT_FIELDS.some((candidate) => candidate === value);
}

export interface AdminProductQuery {
  page: number;
  limit: number;
  search?: string | undefined;
  status?: ProductStatus | undefined;
  sortBy: AdminProductSortField;
  sortOrder: 'asc' | 'desc';
}

/**
 * Which publication move a confirmation dialog is about to make.
 *
 * `reject` is the queue's "Từ chối" (Figma `419:20796`): `PENDING_REVIEW →
 * DRAFT` through `POST …/rejection`, which also stores the reasons for the
 * cooperative to read and notifies its owners (Q37). It is not `unpublish`:
 * that one takes a product off sale and keeps no reason.
 */
export const ADMIN_PRODUCT_ACTIONS = ['publish', 'unpublish', 'reject', 'archive'] as const;
export type AdminProductAction = (typeof ADMIN_PRODUCT_ACTIONS)[number];

/** May this status take that move? The service and the trigger agree with this. */
export function isActionLegal(action: AdminProductAction, status: ProductStatus | null): boolean {
  if (status === null) return false;
  if (action === 'publish') return status === 'DRAFT' || status === 'PENDING_REVIEW';
  if (action === 'unpublish') return status === 'PUBLISHED';
  if (action === 'reject') return status === 'PENDING_REVIEW';
  return status !== 'ARCHIVED';
}

/** The body of `POST admin/products/:id/rejection`. */
export type RejectProductBody = components['schemas']['RejectProductDto'];
export type ProductRejectionReason = RejectProductBody['reasonCodes'][number];

/**
 * The six refusal reasons of Figma `419:20796`, in the order drawn. Typed
 * against the contract, so a code the API renames is a compile error; the
 * labels live in i18n under `reject.reasons`.
 */
export const PRODUCT_REJECTION_REASONS = [
  'PERISHABLE_NOT_MVP',
  'PACKAGING_NOT_FIXED',
  'MISSING_DIMENSIONS',
  'CERTIFICATION_INVALID',
  'IMAGES_UNCLEAR',
  'DESCRIPTION_VIOLATION',
] as const satisfies readonly ProductRejectionReason[];

export function isProductRejectionReason(value: string): value is ProductRejectionReason {
  return PRODUCT_REJECTION_REASONS.some((candidate) => candidate === value);
}

type RawImageReview =
  components['schemas']['AdminProductImageReviewPageResponseDto']['data'][number];
type RawImageReviewMeta = components['schemas']['AdminProductImageReviewPageResponseDto']['meta'];

/** One row of the image queue: the picture plus the product and shop it belongs to. */
export interface AdminProductImageReview extends Omit<
  RawImageReview,
  'vendorName' | 'altText' | 'image' | 'status'
> {
  vendorName: string | null;
  altText: string | null;
  status: ProductImageStatus | null;
  image: { url: string; altText: string } | null;
}

export interface AdminProductImageReviewList {
  items: AdminProductImageReview[];
  meta: RawImageReviewMeta;
}
