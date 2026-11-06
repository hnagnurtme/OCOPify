import type { components } from '@repo/api-contract';
import { PRODUCT_STATUSES, type ProductStatus } from '@repo/shared-types';

/*
 * Every shape below starts at the generated contract. The one thing that has to
 * be restated is nullability: `openapi-typescript` renders a nullable column as
 * `T | unknown`, and `T | unknown` collapses to `unknown`, so `minPriceMinor`
 * arrives unusable. The fix is the same one `features/products/types.ts`
 * already uses — `Omit` the widened keys and declare them `T | null` — rather
 * than a cast at every read site, which is how `as` gets into a feature.
 */

type RawSummary = components['schemas']['VendorProductSummaryPageResponseDto']['data'][number];
type RawListMeta = components['schemas']['VendorProductSummaryPageResponseDto']['meta'];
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

export type VendorProductVariant = Omit<RawVariant, keyof VariantPackaging> & VariantPackaging;

/**
 * Where a photo stands with the platform (DR-0055 §2). `null` for a payload
 * from an API that predates the field.
 */
export const IMAGE_REVIEW_STATUSES = ['PENDING', 'VERIFIED', 'PUBLISHED', 'REJECTED'] as const;
export type ImageReviewStatus = (typeof IMAGE_REVIEW_STATUSES)[number];

export interface VendorProductImage extends Omit<RawImage, 'altText' | 'image' | 'status'> {
  altText: string | null;
  status: ImageReviewStatus | null;
  image: { url: string; altText: string } | null;
}

export interface VendorProductCertification extends Omit<
  RawCertification,
  'verifiedByUserId' | 'verifiedAt' | 'documentUrl'
> {
  verifiedByUserId: string | null;
  verifiedAt: string | null;
  /** The decision scan, signed for ten minutes; `null` when there is none. */
  documentUrl: string | null;
}

/** The album's first picture, as the list endpoint returns it. */
export interface VendorProductThumbnail {
  url: string;
  altText: string;
  width: number | null;
  height: number | null;
}

/**
 * The six refusal codes of Q37, in the order Figma `419:20796` draws them.
 * Typed against the contract, so a code the API drops or renames is a compile
 * error here; the labels live in `vendorCatalog.json` under `rejection.reasons`.
 */
export type ProductRejectionReasonCode =
  components['schemas']['RejectProductDto']['reasonCodes'][number];

export const PRODUCT_REJECTION_REASON_CODES = [
  'PERISHABLE_NOT_MVP',
  'PACKAGING_NOT_FIXED',
  'MISSING_DIMENSIONS',
  'CERTIFICATION_INVALID',
  'IMAGES_UNCLEAR',
  'DESCRIPTION_VIOLATION',
] as const satisfies readonly ProductRejectionReasonCode[];

/**
 * Why the platform sent a draft back (Q37). `null` when the product was never
 * refused, or the shop has resubmitted it since — the API clears it then.
 */
export interface ProductRejection {
  reasonCodes: ProductRejectionReasonCode[];
  note: string | null;
  rejectedAt: string;
}

export interface VendorProductSummary extends Omit<
  RawSummary,
  | 'summary'
  | 'ocopStarRating'
  | 'certificationExpiresAt'
  | 'minPriceMinor'
  | 'defaultVariant'
  | 'primaryImage'
  | 'publishedAt'
  | 'rejection'
> {
  summary: string | null;
  ocopStarRating: number | null;
  certificationExpiresAt: string | null;
  minPriceMinor: number | null;
  defaultVariant: VendorProductVariant | null;
  primaryImage: VendorProductThumbnail | null;
  publishedAt: string | null;
  rejection: ProductRejection | null;
}

export interface VendorProductDetail extends Omit<
  RawDetail,
  'summary' | 'description' | 'publishedAt' | 'variants' | 'images' | 'certifications' | 'rejection'
> {
  summary: string | null;
  description: string | null;
  publishedAt: string | null;
  variants: VendorProductVariant[];
  images: VendorProductImage[];
  certifications: VendorProductCertification[];
  rejection: ProductRejection | null;
}

export interface VendorProductList {
  items: VendorProductSummary[];
  meta: RawListMeta;
}

export type VendorCatalogStats = RawListMeta['stats'];

/** A row of `GET /vendor/product-certifications` — already flat, no widening. */
export type VendorCertificationRow =
  components['schemas']['VendorProductCertificationPageResponseDto']['data'][number];

export interface VendorCertificationList {
  items: VendorCertificationRow[];
  meta: components['schemas']['VendorProductCertificationPageResponseDto']['meta'];
}

export type AttachProductImageBody = components['schemas']['AttachProductImageDto'];
export type DeclareCertificationBody = components['schemas']['CreateProductCertificationDto'];

export type CreateProductBody = components['schemas']['CreateProductDto'];
export type UpdateProductBody = components['schemas']['UpdateVendorProductDto'];
export type CreateVariantBody = components['schemas']['CreateProductVariantDto'];
export type UpdateVariantBody = components['schemas']['UpdateProductVariantDto'];
export type UpdateVariantStockBody = components['schemas']['UpdateVariantStockDto'];

export type CategorySummary =
  components['schemas']['CategorySummaryListResponseDto']['data'][number];
export type ProvinceSummary =
  components['schemas']['ProvinceSummaryListResponseDto']['data'][number];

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

export const CERTIFICATION_STATES = ['VALID', 'EXPIRING', 'EXPIRED'] as const;
export type CertificationState = (typeof CERTIFICATION_STATES)[number];

export const STOCK_STATES = ['IN_STOCK', 'LOW', 'OUT'] as const;
export type StockState = (typeof STOCK_STATES)[number];

export const VENDOR_PRODUCT_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'name',
  'stockQuantity',
  'priceMinor',
] as const;
export type VendorProductSortField = (typeof VENDOR_PRODUCT_SORT_FIELDS)[number];

export interface VendorProductQuery {
  page: number;
  limit: number;
  search?: string | undefined;
  status?: ProductStatus | undefined;
  categoryId?: string | undefined;
  certificationState?: CertificationState | undefined;
  stockState?: StockState | undefined;
  sortBy: VendorProductSortField;
  sortOrder: 'asc' | 'desc';
}
