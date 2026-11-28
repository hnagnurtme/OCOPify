import type { components } from '@repo/api-contract';

import { ApiError, apiRequest, isRecord, resolveMediaUrl } from './api-client';
import { getProducts } from './products';
import type { ProductCard, PublicImage } from './products';

export interface PublicBanner {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  altText: string;
  ctaLabel: string | null;
  sortOrder: number;
}

export interface PublicCategory {
  id: string;
  slug: string;
  name: string;
  parentId: string | null;
  imageUrl: string | null;
  sortOrder: number;
}

export interface PublicVendorSummary {
  id: string;
  slug: string;
  displayName: string;
  description: string;
  logoUrl: string | null;
  coverUrl: string | null;
  provinceName: string;
  publishedProductCount: number;
  fiveStarProductCount: number;
  ratingAverage: number | null;
  ratingCount: number;
  followerCount: number;
  chatResponseRate: number | null;
}

export interface PublicStorySummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverUrl: string | null;
  readingTimeMinutes: number;
  provinceName: string;
  vendorName: string;
}

export interface PublicVendorCollection {
  id: string;
  slug: string;
  name: string;
  description: string;
  coverUrl: string | null;
  productCount: number;
  previewProducts: ProductCard[];
}

export interface PublicVendorVoucher {
  id: string;
  code: string;
  title: string;
  description: string;
  expiresAt: string | null;
}

export interface PublicVendorStory {
  title: string;
  excerpt: string;
  content: string;
  coverUrl: string | null;
  provinceName: string;
}

export interface TrendingSearchTerm {
  term: string;
  searchCount: number;
  growthPercent: number | null;
}

export type PublicRegion = components['schemas']['RegionSummaryListResponseDto']['data'][number];
export type PublicProvince =
  components['schemas']['ProvinceSummaryListResponseDto']['data'][number];

export interface ProvinceFeaturedProduct {
  id: string;
  slug: string;
  name: string;
  ocopStarRating: 3 | 4 | 5;
  priceMinor: number;
  currencyCode: string;
  thumbnailUrl: string | null;
}

export interface ProvinceMapStatItem {
  provinceCode: string;
  provinceName: string;
  provinceSlug: string;
  regionCode: string;
  regionName: string;
  totalProducts: number;
  fiveStarProducts: number;
  fourStarProducts: number;
  threeStarProducts: number;
  totalVendors: number;
  topVendorNames: string[];
  featuredProducts: ProvinceFeaturedProduct[];
}

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function readNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function readNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function readNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readImageUrl(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return resolveMediaUrl(value);
  if (isRecord(value) && typeof value['url'] === 'string' && value['url'].length > 0) {
    return resolveMediaUrl(value['url']);
  }
  return null;
}

function extractArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter(isRecord);
  }
  if (!isRecord(payload)) {
    throw new ApiError('Máy chủ trả về dữ liệu không hợp lệ.');
  }
  const data = payload['data'];
  if (Array.isArray(data)) {
    return data.filter(isRecord);
  }
  if (isRecord(data) && Array.isArray(data['items'])) {
    return data['items'].filter(isRecord);
  }
  return [];
}

function extractObject(payload: unknown): Record<string, unknown> | null {
  if (!isRecord(payload)) return null;
  if (isRecord(payload['data'])) return payload['data'];
  if (payload['data'] === null) return null;
  return payload;
}

export async function getBanners(): Promise<PublicBanner[]> {
  const payload = await apiRequest('/banners');
  return extractArray(payload).map((raw, index) => {
    const mobileImage = isRecord(raw['mobileImage']) ? raw['mobileImage'] : null;
    const desktopImage = isRecord(raw['desktopImage']) ? raw['desktopImage'] : null;
    const cta = isRecord(raw['cta']) ? raw['cta'] : null;
    return {
      id: readString(raw['id'], `banner-${String(index)}`),
      title: readString(raw['title']),
      description: readString(raw['description'] ?? raw['subtitle']),
      imageUrl: readImageUrl(mobileImage ?? desktopImage ?? raw['image']),
      altText: readString(mobileImage?.['altText'] ?? desktopImage?.['altText'] ?? raw['title']),
      ctaLabel: readNullableString(cta?.['label']),
      sortOrder: readNumber(raw['sortOrder'], index),
    };
  });
}

export async function getCategories(): Promise<PublicCategory[]> {
  const payload = await apiRequest('/categories');
  return extractArray(payload).map((raw, index) => ({
    id: readString(raw['id'], `category-${String(index)}`),
    slug: readString(raw['slug'], readString(raw['id'], `category-${String(index)}`)),
    name: readString(raw['name']),
    parentId: readNullableString(raw['parentId']),
    imageUrl: readImageUrl(raw['image']),
    sortOrder: readNumber(raw['sortOrder'], index),
  }));
}

export async function getFeaturedVendors(): Promise<PublicVendorSummary[]> {
  const payload = await apiRequest('/vendors?page=1&limit=10&isFeatured=true');
  return extractArray(payload).map((raw, index) => parseVendorSummary(raw, index));
}

function parseVendorSummary(raw: Record<string, unknown>, index = 0): PublicVendorSummary {
  const location = isRecord(raw['location']) ? raw['location'] : null;
  return {
    id: readString(raw['id'], `vendor-${String(index)}`),
    slug: readString(raw['slug'], readString(raw['id'], `vendor-${String(index)}`)),
    displayName: readString(raw['displayName'] ?? raw['name']),
    description: readString(raw['description']),
    logoUrl: readImageUrl(raw['logo']),
    coverUrl: readImageUrl(raw['cover']),
    provinceName: readString(location?.['provinceName'] ?? raw['provinceName']),
    publishedProductCount: readNumber(raw['publishedProductCount'], 0),
    fiveStarProductCount: readNumber(raw['fiveStarProductCount'], 0),
    ratingAverage: readNullableNumber(raw['ratingAverage']),
    ratingCount: readNumber(raw['ratingCount'], 0),
    followerCount: readNumber(raw['followerCount'], 0),
    chatResponseRate: readNullableNumber(raw['chatResponseRate']),
  };
}

export async function getStories(): Promise<PublicStorySummary[]> {
  const payload = await apiRequest('/stories?page=1&limit=5');
  return extractArray(payload).map((raw, index) => {
    const location = isRecord(raw['location']) ? raw['location'] : null;
    const vendor = isRecord(raw['vendor']) ? raw['vendor'] : null;
    return {
      id: readString(raw['id'], `story-${String(index)}`),
      slug: readString(raw['slug'], readString(raw['id'], `story-${String(index)}`)),
      title: readString(raw['title']),
      excerpt: readString(raw['excerpt'] ?? raw['summary']),
      coverUrl: readImageUrl(raw['cover'] ?? raw['image']),
      readingTimeMinutes: readNumber(raw['readingTimeMinutes'], 5),
      provinceName: readString(location?.['provinceName'] ?? raw['provinceName']),
      vendorName: readString(vendor?.['displayName'] ?? raw['vendorName']),
    };
  });
}

export async function getTrendingSearches(): Promise<TrendingSearchTerm[]> {
  const payload = await apiRequest('/trending-searches');
  return extractArray(payload).map((raw) => ({
    term: readString(raw['term'] ?? raw['keyword'] ?? raw['query']),
    searchCount: readNumber(raw['searchCount'] ?? raw['count'], 0),
    growthPercent: readNullableNumber(raw['growthPercent']),
  }));
}

export interface CurrentFlashSale {
  products: ProductCard[];
  endsAt: string | null;
  serverTime: string | null;
  receivedAt: number;
}

export async function getCurrentFlashSale(): Promise<CurrentFlashSale> {
  const campaignPayload =
    await apiRequest<components['schemas']['PublicCurrentFlashSaleResponseDto']>(
      '/flash-sales/current',
    );
  const campaign = extractObject(campaignPayload);
  if (!campaign) {
    return { products: [], endsAt: null, serverTime: null, receivedAt: Date.now() };
  }

  const campaignId = readString(campaign['id']);
  if (!campaignId) {
    throw new ApiError('Chiến dịch Flash Sale thiếu mã định danh.');
  }

  const productsPayload = await apiRequest<
    components['schemas']['FlashSaleProductCardPageResponseDto']
  >(`/flash-sales/${encodeURIComponent(campaignId)}/products?page=1&limit=10`);
  const products = extractArray(productsPayload).map((entry, index) => {
    if (!isRecord(entry['product'])) {
      throw new ApiError('Dữ liệu sản phẩm Flash Sale không hợp lệ.');
    }
    const product = parseLooseProductCard(entry['product'], index);
    return {
      ...product,
      defaultVariantId: readString(entry['variantId']),
      defaultVariantName: readString(entry['variantName'], 'Tiêu chuẩn'),
      priceMinor: readNumber(entry['salePriceMinor']),
      originalPriceMinor: readNumber(entry['regularPriceMinor']),
      currencyCode: readString(entry['currencyCode'], 'VND'),
    };
  });
  return {
    products,
    endsAt: readNullableString(campaign['endsAt']),
    serverTime: readNullableString(campaign['serverTime']),
    receivedAt: Date.now(),
  };
}

export async function getPublicVendorDetail(slugOrId: string): Promise<PublicVendorSummary | null> {
  const encoded = encodeURIComponent(slugOrId);
  const payload = await apiRequest(`/vendors/${encoded}`);
  const obj = extractObject(payload);
  if (!obj) return null;
  return parseVendorSummary(obj);
}

function parseLooseProductCard(raw: Record<string, unknown>, index: number): ProductCard {
  const thumbRaw = isRecord(raw['thumbnail']) ? raw['thumbnail'] : null;
  const thumbnail: PublicImage | null =
    thumbRaw && typeof thumbRaw['url'] === 'string'
      ? {
          url: thumbRaw['url'],
          altText: readString(thumbRaw['altText'], readString(raw['name'])),
          width: readNullableNumber(thumbRaw['width']),
          height: readNullableNumber(thumbRaw['height']),
        }
      : null;
  const originRaw = isRecord(raw['origin']) ? raw['origin'] : null;
  const vendorRaw = isRecord(raw['vendor']) ? raw['vendor'] : null;
  const rawStars = raw['ocopStarRating'];
  const ocopStarRating: 3 | 4 | 5 = rawStars === 5 ? 5 : rawStars === 4 ? 4 : 3;

  return {
    id: readString(raw['id'], `prod-${String(index)}`),
    slug: readString(raw['slug'], readString(raw['id'], `prod-${String(index)}`)),
    name: readString(raw['name']),
    summary: readString(raw['summary']),
    thumbnail,
    origin: originRaw
      ? {
          provinceCode: readString(originRaw['provinceCode']),
          provinceName: readString(originRaw['provinceName']),
          regionCode: readString(originRaw['regionCode']),
          regionName: readString(originRaw['regionName']),
        }
      : null,
    vendor: {
      id: readString(vendorRaw?.['id']),
      slug: readString(vendorRaw?.['slug']),
      displayName: readString(vendorRaw?.['displayName']),
    },
    ocopStarRating,
    defaultVariantId: readString(raw['defaultVariantId']),
    defaultVariantName: readString(raw['defaultVariantName'], 'Tiêu chuẩn'),
    priceMinor: readNumber(raw['priceMinor'], 0),
    originalPriceMinor: readNullableNumber(raw['originalPriceMinor']),
    currencyCode: readString(raw['currencyCode'], 'VND'),
    soldCount: readNumber(raw['soldCount'], 0),
    ratingAverage: readNullableNumber(raw['ratingAverage']),
    ratingCount: readNumber(raw['ratingCount'], 0),
  };
}

export async function getPublicVendorProducts(slugOrId: string): Promise<ProductCard[]> {
  const encoded = encodeURIComponent(slugOrId);
  const payload = await apiRequest(`/vendors/${encoded}/products?page=1&limit=40`);
  return extractArray(payload).map((raw, index) => parseLooseProductCard(raw, index));
}

export async function getPublicVendorCollections(
  slugOrId: string,
): Promise<PublicVendorCollection[]> {
  const encoded = encodeURIComponent(slugOrId);
  const payload = await apiRequest(`/vendors/${encoded}/collections`);
  return extractArray(payload).map((raw, index) => {
    const previewRaw = Array.isArray(raw['previewProducts'])
      ? raw['previewProducts'].filter(isRecord)
      : [];
    const previewProducts = previewRaw.map((item, idx) => parseLooseProductCard(item, idx));
    return {
      id: readString(raw['id'], `col-${String(index)}`),
      slug: readString(raw['slug'], readString(raw['id'], `col-${String(index)}`)),
      name: readString(raw['name'] ?? raw['title']),
      description: readString(raw['description']),
      coverUrl: readImageUrl(raw['cover'] ?? raw['image']),
      productCount: readNumber(raw['productCount'], previewProducts.length),
      previewProducts,
    };
  });
}

export async function getPublicVendorVouchers(slugOrId: string): Promise<PublicVendorVoucher[]> {
  const encoded = encodeURIComponent(slugOrId);
  const payload = await apiRequest(`/vendors/${encoded}/vouchers`);
  return extractArray(payload).map((raw, index) => ({
    id: readString(raw['id'], `voucher-${String(index)}`),
    code: readString(raw['code']),
    title: readString(raw['title'] ?? raw['name']),
    description: readString(raw['description'] ?? raw['condition']),
    expiresAt: readNullableString(raw['expiresAt']),
  }));
}

export async function getPublicVendorStory(slugOrId: string): Promise<PublicVendorStory | null> {
  const encoded = encodeURIComponent(slugOrId);
  const payload = await apiRequest(`/vendors/${encoded}/story`);
  const obj = extractObject(payload);
  if (!obj || Object.keys(obj).length === 0) return null;
  const location = isRecord(obj['location']) ? obj['location'] : null;
  return {
    title: readString(obj['title']),
    excerpt: readString(obj['excerpt'] ?? obj['summary']),
    content: readString(obj['content'] ?? obj['body'] ?? obj['excerpt']),
    coverUrl: readImageUrl(obj['cover'] ?? obj['image']),
    provinceName: readString(location?.['provinceName'] ?? obj['provinceName']),
  };
}

export async function getRegions(): Promise<PublicRegion[]> {
  const payload =
    await apiRequest<components['schemas']['RegionSummaryListResponseDto']>('/regions');
  return extractArray(payload).map((raw, idx) => ({
    id: readString(raw['id'], `region-${String(idx)}`),
    code: readString(raw['code'], `REGION_${String(idx)}`),
    slug: readString(raw['slug'], readString(raw['code'], `region-${String(idx)}`)),
    name: readString(raw['name']),
    sortOrder: readNumber(raw['sortOrder'], idx),
  }));
}

export async function getProvinces(regionCode?: string): Promise<PublicProvince[]> {
  const query = regionCode ? `?regionCode=${encodeURIComponent(regionCode)}` : '';
  const payload = await apiRequest<components['schemas']['ProvinceSummaryListResponseDto']>(
    `/provinces${query}`,
  );
  return extractArray(payload).map((raw, idx) => ({
    id: readString(raw['id'], `prov-${String(idx)}`),
    code: readString(raw['code'], `PROV_${String(idx)}`),
    slug: readString(raw['slug'], readString(raw['code'], `prov-${String(idx)}`)),
    name: readString(raw['name']),
    regionCode: readString(raw['regionCode']),
    regionName: readString(raw['regionName']),
    sortOrder: readNumber(raw['sortOrder'], idx),
  }));
}

export async function getProvinceMapStats(): Promise<ProvinceMapStatItem[]> {
  const payload = await apiRequest('/provinces/map-stats');
  const root = extractObject(payload);
  const provincesRaw =
    root && Array.isArray(root['provinces'])
      ? root['provinces'].filter(isRecord)
      : extractArray(payload);

  const REGION_NAMES: Record<string, string> = {
    DBSH: 'Đồng bằng sông Hồng',
    TDMNPB: 'Trung du & Miền núi phía Bắc',
    BTB_DHMT: 'Bắc Trung Bộ & Duyên hải miền Trung',
    TAY_NGUYEN: 'Tây Nguyên',
    DONG_NAM_BO: 'Đông Nam Bộ',
    DBSCL: 'Đồng bằng sông Cửu Long',
    NORTH: 'Miền Bắc',
    CENTRAL: 'Miền Trung & Tây Nguyên',
    SOUTH: 'Miền Nam',
    RED_RIVER_DELTA: 'Đồng bằng sông Hồng',
    NORTHERN_MIDLANDS: 'Trung du & Miền núi phía Bắc',
    NORTH_CENTRAL: 'Bắc Trung Bộ & Duyên hải miền Trung',
    CENTRAL_HIGHLANDS: 'Tây Nguyên',
    SOUTHEAST: 'Đông Nam Bộ',
    MEKONG_DELTA: 'Đồng bằng sông Cửu Long',
  };

  return provincesRaw.map((raw, idx) => {
    const featuredRaw = Array.isArray(raw['featuredProducts'])
      ? raw['featuredProducts'].filter(isRecord)
      : [];
    const featuredProducts: ProvinceFeaturedProduct[] = featuredRaw.map((fp, fpIdx) => {
      const starRaw = fp['ocopStarRating'];
      const ocopStarRating: 3 | 4 | 5 = starRaw === 5 ? 5 : starRaw === 4 ? 4 : 3;
      return {
        id: readString(fp['id'], `fp-${String(idx)}-${String(fpIdx)}`),
        slug: readString(fp['slug'], readString(fp['id'], `fp-${String(idx)}-${String(fpIdx)}`)),
        name: readString(fp['name']),
        ocopStarRating,
        priceMinor: readNumber(fp['priceMinor'], 0),
        currencyCode: readString(fp['currencyCode'], 'VND'),
        thumbnailUrl: readNullableString(fp['thumbnailUrl']),
      };
    });

    const topVendorNames = Array.isArray(raw['topVendorNames'])
      ? raw['topVendorNames'].filter((v): v is string => typeof v === 'string' && v.length > 0)
      : [];
    const regionCode = readString(raw['regionCode'], 'VN');
    const regionName = readString(raw['regionName'], REGION_NAMES[regionCode] ?? 'Việt Nam');

    return {
      provinceCode: readString(raw['provinceCode'] ?? raw['code'], `PROV_${String(idx)}`),
      provinceName: readString(raw['provinceName'] ?? raw['name'], 'Tỉnh thành'),
      provinceSlug: readString(raw['provinceSlug'] ?? raw['slug']),
      regionCode,
      regionName,
      totalProducts: readNumber(
        raw['productCount'] ?? raw['totalProducts'],
        featuredProducts.length,
      ),
      fiveStarProducts: readNumber(raw['fiveStarCount'] ?? raw['fiveStarProducts'], 0),
      fourStarProducts: readNumber(raw['fourStarCount'] ?? raw['fourStarProducts'], 0),
      threeStarProducts: readNumber(raw['threeStarCount'] ?? raw['threeStarProducts'], 0),
      totalVendors: readNumber(raw['vendorCount'] ?? raw['totalVendors'], topVendorNames.length),
      topVendorNames,
      featuredProducts,
    };
  });
}

export { getProducts };
