import type { components } from '@repo/api-contract';

export interface LocationSummary {
  provinceCode: string;
  provinceName: string;
  regionCode: string;
  regionName: string;
}

export interface PublicImage {
  url: string;
  altText: string;
  width?: number | null;
  height?: number | null;
}

export type RawProductDetail = components['schemas']['ProductDetailResponseDto']['data'];

export interface ProductCertificationItem {
  starRating: number;
  certificateNumber: string;
  issuingAuthority: string;
  issuedAt: string;
  expiresAt: string;
  documentUrl?: string | null;
}

export interface ProductDetailItem extends Omit<
  RawProductDetail,
  'origin' | 'thumbnail' | 'images' | 'certification'
> {
  origin: LocationSummary | null;
  thumbnail: PublicImage | null;
  images: PublicImage[];
  certification: ProductCertificationItem;
}

export type ProductVariantItem = ProductDetailItem['variants'][number];

export interface ReviewMediaItem {
  type: 'IMAGE' | 'VIDEO';
  url: string;
  thumbnailUrl?: string;
}

export interface ProductReviewItem {
  id: string;
  reviewerName: string;
  reviewerAvatarUrl?: string | null;
  rating: number;
  content: string;
  media: ReviewMediaItem[];
  variantName?: string | null;
  isVerifiedPurchase: boolean;
  helpfulCount: number;
  vendorReply?: string | null;
  vendorReplyAt?: string | null;
  createdAt: string;
}

export interface ProductReviewsResponse {
  data: ProductReviewItem[];
  summary: {
    averageRating: number;
    totalReviews: number;
    breakdown: {
      1: number;
      2: number;
      3: number;
      4: number;
      5: number;
    };
    mediaCount: number;
  };
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export type ProductReviewsSummary = ProductReviewsResponse['summary'];
export type ProductReviewMediaItem = ReviewMediaItem;

export interface QueryProductReviewsFilters {
  rating?: number | undefined;
  hasMedia?: boolean | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}
