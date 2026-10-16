export interface VendorDetailItem {
  id: string;
  slug: string;
  displayName: string;
  description?: string | null;
  logo?: {
    url: string;
    altText?: string;
  } | null;
  cover?: {
    url: string;
    altText?: string;
  } | null;
  location?: {
    provinceCode: string;
    provinceName: string;
    regionCode: string;
    regionName: string;
  } | null;
  publishedProductCount: number;
  fiveStarProductCount: number;
  ratingAverage?: number | null;
  ratingCount: number;
  followerCount: number;
  chatResponseRate: number;
  farmerCount: number;
  totalSoldCount: number;
}

export interface VendorVoucherItem {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  minOrderValueMinor: number;
  maxDiscountMinor?: number | null;
  expiresAt: string;
  isActive: boolean;
}

export interface VendorCollectionItem {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  cover?: {
    url: string;
    altText?: string;
  } | null;
  productCount: number;
  previewThumbnails: string[];
  remainingProductCount: number;
}

export interface VendorCollectionDetailItem {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  cover?: {
    url: string;
    altText?: string;
  } | null;
  productCount: number;
  vendor: {
    id: string;
    slug: string;
    displayName: string;
  };
  products: {
    id: string;
    slug: string;
    name: string;
    thumbnail?: {
      url: string;
      altText?: string;
      width?: number;
      height?: number;
    } | null;
    priceMinor: number;
    ratingAverage?: number | null;
    ratingCount: number;
    soldCount: number;
    ocopStarRating: number;
    provinceName?: string | null;
  }[];
  productsMeta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  otherCollections: {
    id: string;
    slug: string;
    title: string;
    productCount: number;
    cover?: {
      url: string;
      altText?: string;
      width?: number;
      height?: number;
    } | null;
  }[];
}

export interface VendorStoryItem {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  cover?: {
    url: string;
    altText?: string;
  } | null;
  farmerCount: number;
  totalSoldCount: number;
  ocopCertifiedPercent: number;
}

export type VendorTabType = 'storefront' | 'products' | 'collections';

export type ProductSortOption = 'popular' | 'newest' | 'bestselling' | 'price_asc' | 'price_desc';

export interface VendorCategoryItem {
  id: string;
  name: string;
  slug: string;
  productCount: number;
}
