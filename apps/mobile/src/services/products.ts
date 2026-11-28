import { apiRequest, isRecord, ApiError, resolveMediaUrl } from './api-client';

export interface PublicImage {
  url: string;
  altText: string;
  width: number | null;
  height: number | null;
}

export interface ProductCard {
  id: string;
  slug: string;
  name: string;
  summary: string;
  thumbnail: PublicImage | null;
  origin: {
    provinceCode: string;
    provinceName: string;
    regionCode: string;
    regionName: string;
  } | null;
  vendor: {
    id: string;
    slug: string;
    displayName: string;
  };
  ocopStarRating: 3 | 4 | 5;
  defaultVariantId: string;
  defaultVariantName: string;
  priceMinor: number;
  originalPriceMinor?: number | null | undefined;
  currencyCode: string;
  soldCount: number;
  ratingAverage: number | null;
  ratingCount: number;
  tags?: string[] | undefined;
}

export interface PublicReviewMedia {
  id: string;
  type: 'IMAGE' | 'VIDEO';
  url: string;
  thumbnailUrl: string | null;
}

export interface PublicProductReview {
  id: string;
  authorName: string;
  authorAvatarUrl: string | null;
  rating: number;
  content: string;
  variantName: string | null;
  isVerifiedPurchase: boolean;
  createdAt: string;
  media: PublicReviewMedia[];
  vendorReply: {
    content: string;
    repliedAt: string;
  } | null;
}

export type ProductDetail = ProductCard & {
  description: string;
  category: {
    id: string;
    slug: string;
    name: string;
    parentId: string | null;
  };
  images: PublicImage[];
  variants: {
    id: string;
    sku: string;
    name: string;
    priceMinor: number;
    originalPriceMinor?: number | null | undefined;
    stockQuantity: number;
    currencyCode: string;
    isDefault: boolean;
  }[];
  certification: {
    starRating: 3 | 4 | 5;
    certificateNumber: string;
    issuingAuthority: string;
    issuedAt: string;
    expiresAt: string;
    documentUrl?: string | null | undefined;
  };
  reviews: PublicProductReview[];
};

export interface ProductPage {
  data: ProductCard[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new ApiError(`Dữ liệu sản phẩm không hợp lệ: thiếu ${field}.`);
  }
  return value;
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ApiError(`Dữ liệu sản phẩm không hợp lệ: thiếu ${field}.`);
  }
  return value;
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new ApiError(`Dữ liệu sản phẩm không hợp lệ: thiếu ${field}.`);
  }
  return value;
}

function requireNullableNumber(value: unknown, field: string): number | null {
  if (value === null) {
    return null;
  }
  return requireNumber(value, field);
}

function requireImage(value: unknown): PublicImage {
  if (!isRecord(value)) {
    throw new ApiError('Dữ liệu ảnh sản phẩm không hợp lệ.');
  }

  const width = value['width'];
  const height = value['height'];
  if (width !== null && typeof width !== 'number') {
    throw new ApiError('Kích thước ảnh sản phẩm không hợp lệ.');
  }
  if (height !== null && typeof height !== 'number') {
    throw new ApiError('Kích thước ảnh sản phẩm không hợp lệ.');
  }

  const rawUrl = requireString(value['url'], 'thumbnail.url');
  return {
    url: resolveMediaUrl(rawUrl) ?? rawUrl,
    altText: requireString(value['altText'], 'thumbnail.altText'),
    width,
    height,
  };
}

function requireProductCard(value: unknown): ProductCard {
  if (!isRecord(value)) {
    throw new ApiError('Dữ liệu sản phẩm không hợp lệ.');
  }

  const thumbnailValue = value['thumbnail'];
  const originValue = value['origin'];
  const vendorValue = value['vendor'];
  const starRating = value['ocopStarRating'];
  const tagsValue = value['tags'];
  let tags: string[] | undefined;

  if (thumbnailValue !== null && !isRecord(thumbnailValue)) {
    throw new ApiError('Ảnh sản phẩm không hợp lệ.');
  }
  if (originValue !== null && !isRecord(originValue)) {
    throw new ApiError('Xuất xứ sản phẩm không hợp lệ.');
  }
  if (!isRecord(vendorValue)) {
    throw new ApiError('Thông tin gian hàng không hợp lệ.');
  }
  if (starRating !== 3 && starRating !== 4 && starRating !== 5) {
    throw new ApiError('Hạng sao OCOP không hợp lệ.');
  }
  if (tagsValue !== undefined) {
    if (!Array.isArray(tagsValue) || !tagsValue.every((tag) => typeof tag === 'string')) {
      throw new ApiError('Nhãn sản phẩm không hợp lệ.');
    }
    tags = tagsValue.map((tag) => requireString(tag, 'tags[]'));
  }

  let origin: ProductCard['origin'] = null;
  if (isRecord(originValue)) {
    origin = {
      provinceCode: requireString(originValue['provinceCode'], 'origin.provinceCode'),
      provinceName: requireString(originValue['provinceName'], 'origin.provinceName'),
      regionCode: requireString(originValue['regionCode'], 'origin.regionCode'),
      regionName: requireString(originValue['regionName'], 'origin.regionName'),
    };
  }

  const originalPriceMinor = value['originalPriceMinor'];
  if (
    originalPriceMinor !== undefined &&
    originalPriceMinor !== null &&
    typeof originalPriceMinor !== 'number'
  ) {
    throw new ApiError('Giá gốc sản phẩm không hợp lệ.');
  }

  return {
    id: requireString(value['id'], 'id'),
    slug: requireString(value['slug'], 'slug'),
    name: requireString(value['name'], 'name'),
    summary: requireString(value['summary'], 'summary'),
    thumbnail: isRecord(thumbnailValue) ? requireImage(thumbnailValue) : null,
    origin,
    vendor: {
      id: requireString(vendorValue['id'], 'vendor.id'),
      slug: requireString(vendorValue['slug'], 'vendor.slug'),
      displayName: requireString(vendorValue['displayName'], 'vendor.displayName'),
    },
    ocopStarRating: starRating,
    defaultVariantId: requireString(value['defaultVariantId'], 'defaultVariantId'),
    defaultVariantName: requireString(value['defaultVariantName'], 'defaultVariantName'),
    priceMinor: requireNumber(value['priceMinor'], 'priceMinor'),
    originalPriceMinor,
    currencyCode: requireString(value['currencyCode'], 'currencyCode'),
    soldCount: requireNumber(value['soldCount'], 'soldCount'),
    ratingAverage: requireNullableNumber(value['ratingAverage'], 'ratingAverage'),
    ratingCount: requireNumber(value['ratingCount'], 'ratingCount'),
    tags,
  };
}

function requireProductDetail(value: unknown): ProductDetail {
  if (!isRecord(value)) {
    throw new ApiError('Chi tiết sản phẩm không hợp lệ.');
  }

  const card = requireProductCard(value);
  const categoryValue = value['category'];
  const imagesValue = value['images'];
  const variantsValue = value['variants'];
  const certificationValue = value['certification'];

  if (!isRecord(categoryValue) || !Array.isArray(imagesValue) || !Array.isArray(variantsValue)) {
    throw new ApiError('Chi tiết sản phẩm không đầy đủ.');
  }
  if (!isRecord(certificationValue)) {
    throw new ApiError('Thông tin chứng nhận sản phẩm không hợp lệ.');
  }

  const starRating = certificationValue['starRating'];
  if (starRating !== 3 && starRating !== 4 && starRating !== 5) {
    throw new ApiError('Hạng sao chứng nhận không hợp lệ.');
  }

  const documentUrl = certificationValue['documentUrl'];
  if (documentUrl !== undefined && documentUrl !== null && typeof documentUrl !== 'string') {
    throw new ApiError('Đường dẫn chứng nhận không hợp lệ.');
  }

  const variants = variantsValue.map((variantValue): ProductDetail['variants'][number] => {
    if (!isRecord(variantValue)) {
      throw new ApiError('Thông tin phân loại sản phẩm không hợp lệ.');
    }
    const variantOriginalPrice = variantValue['originalPriceMinor'];
    if (
      variantOriginalPrice !== undefined &&
      variantOriginalPrice !== null &&
      typeof variantOriginalPrice !== 'number'
    ) {
      throw new ApiError('Giá gốc phân loại không hợp lệ.');
    }

    return {
      id: requireString(variantValue['id'], 'variant.id'),
      sku: requireString(variantValue['sku'], 'variant.sku'),
      name: requireString(variantValue['name'], 'variant.name'),
      priceMinor: requireNumber(variantValue['priceMinor'], 'variant.priceMinor'),
      originalPriceMinor: variantOriginalPrice,
      stockQuantity: requireNumber(variantValue['stockQuantity'], 'variant.stockQuantity'),
      currencyCode: requireString(variantValue['currencyCode'], 'variant.currencyCode'),
      isDefault: requireBoolean(variantValue['isDefault'], 'variant.isDefault'),
    };
  });

  const reviewsRaw = Array.isArray(value['reviews']) ? value['reviews'].filter(isRecord) : [];
  const reviews: PublicProductReview[] = reviewsRaw.map((rev, idx) => {
    const mediaRaw = Array.isArray(rev['media']) ? rev['media'].filter(isRecord) : [];
    const media: PublicReviewMedia[] = mediaRaw
      .map((m, mIdx): PublicReviewMedia => ({
        id:
          typeof m['id'] === 'string' && m['id'] ? m['id'] : `media-${String(idx)}-${String(mIdx)}`,
        type: m['type'] === 'VIDEO' ? 'VIDEO' : 'IMAGE',
        url: typeof m['url'] === 'string' ? m['url'] : '',
        thumbnailUrl: typeof m['thumbnailUrl'] === 'string' ? m['thumbnailUrl'] : null,
      }))
      .filter((m) => m.url.length > 0);

    const replyRaw = isRecord(rev['vendorReply']) ? rev['vendorReply'] : null;

    return {
      id: typeof rev['id'] === 'string' && rev['id'] ? rev['id'] : `rev-${String(idx)}`,
      authorName:
        typeof rev['authorName'] === 'string' && rev['authorName']
          ? rev['authorName']
          : 'Khách hàng OCOPify',
      authorAvatarUrl: typeof rev['authorAvatarUrl'] === 'string' ? rev['authorAvatarUrl'] : null,
      rating:
        typeof rev['rating'] === 'number' && Number.isFinite(rev['rating']) ? rev['rating'] : 5,
      content: typeof rev['content'] === 'string' ? rev['content'] : '',
      variantName: typeof rev['variantName'] === 'string' ? rev['variantName'] : null,
      isVerifiedPurchase: rev['isVerifiedPurchase'] !== false,
      createdAt: typeof rev['createdAt'] === 'string' ? rev['createdAt'] : new Date().toISOString(),
      media,
      vendorReply:
        replyRaw && typeof replyRaw['content'] === 'string'
          ? {
              content: replyRaw['content'],
              repliedAt:
                typeof replyRaw['repliedAt'] === 'string'
                  ? replyRaw['repliedAt']
                  : new Date().toISOString(),
            }
          : null,
    };
  });

  return {
    ...card,
    description: requireString(value['description'], 'description'),
    category: {
      id: requireString(categoryValue['id'], 'category.id'),
      slug: requireString(categoryValue['slug'], 'category.slug'),
      name: requireString(categoryValue['name'], 'category.name'),
      parentId:
        categoryValue['parentId'] === null
          ? null
          : requireString(categoryValue['parentId'], 'category.parentId'),
    },
    images: imagesValue.map(requireImage),
    variants,
    certification: {
      starRating,
      certificateNumber: requireString(
        certificationValue['certificateNumber'],
        'certification.certificateNumber',
      ),
      issuingAuthority: requireString(
        certificationValue['issuingAuthority'],
        'certification.issuingAuthority',
      ),
      issuedAt: requireString(certificationValue['issuedAt'], 'certification.issuedAt'),
      expiresAt: requireString(certificationValue['expiresAt'], 'certification.expiresAt'),
      documentUrl,
    },
    reviews,
  };
}

export async function getProducts(search?: string): Promise<ProductPage> {
  const params = new URLSearchParams({ page: '1', limit: '20' });
  if (search?.trim()) {
    params.set('search', search.trim());
  }

  const payload = await apiRequest(`/products?${params.toString()}`);
  if (!isRecord(payload) || !Array.isArray(payload['data']) || !isRecord(payload['meta'])) {
    throw new ApiError('Máy chủ trả về danh sách sản phẩm không hợp lệ.');
  }

  const meta = payload['meta'];
  return {
    data: payload['data'].map(requireProductCard),
    meta: {
      page: requireNumber(meta['page'], 'meta.page'),
      limit: requireNumber(meta['limit'], 'meta.limit'),
      total: requireNumber(meta['total'], 'meta.total'),
      totalPages: requireNumber(meta['totalPages'], 'meta.totalPages'),
    },
  };
}

export async function getProductBySlug(slug: string): Promise<ProductDetail> {
  const payload = await apiRequest(`/products/${encodeURIComponent(slug)}`);
  if (!isRecord(payload) || !('data' in payload)) {
    throw new ApiError('Máy chủ trả về chi tiết sản phẩm không hợp lệ.');
  }
  return requireProductDetail(payload['data']);
}
