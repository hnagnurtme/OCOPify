import type { components } from '@repo/api-contract';

type Schemas = components['schemas'];

// Banners
export type PublicBannersResponse = Schemas['PublicBannersResponseDto'];
export type BannerItem = PublicBannersResponse['data'][number];
export type BannerCta =
  | {
      type: 'PRODUCT';
      label: string;
      productSlug: string;
    }
  | {
      type: 'VENDOR';
      label: string;
      vendorSlug: string;
    }
  | {
      type: 'STORY';
      label: string;
      storySlug: string;
    }
  | {
      type: 'CATEGORY';
      label: string;
      categorySlug: string;
    }
  | {
      type: 'CATALOG';
      label: string;
      categorySlug?: string | undefined;
      regionCode?: string | undefined;
      provinceCode?: string | undefined;
      ocopStarRating?: number | undefined;
      isFeatured?: boolean | undefined;
    }
  | {
      type: 'EXTERNAL';
      label: string;
      externalUrl: string;
    };

// Categories & Geography
export type CategorySummaryResponse = Schemas['CategorySummaryListResponseDto'];
export type CategorySummaryItem = CategorySummaryResponse['data'][number];

export type RegionSummaryResponse = Schemas['RegionSummaryListResponseDto'];
export type RegionSummaryItem = RegionSummaryResponse['data'][number];

export type ProvinceSummaryResponse = Schemas['ProvinceSummaryListResponseDto'];
export type ProvinceSummaryItem = ProvinceSummaryResponse['data'][number];

// Province Map Stats (Interactive Map)
export type ProvinceMapStatsResponse = Schemas['ProvinceMapStatsResponseDto'];
export type ProvinceMapStatsData = ProvinceMapStatsResponse['data'];
export type ProvinceMapStatItem = ProvinceMapStatsData['provinces'][number];

// Flash Sale
export type PublicCurrentFlashSaleResponse = Schemas['PublicCurrentFlashSaleResponseDto'];
export interface FlashSaleCampaign {
  id: string;
  name: string;
  slug: string;
  startsAt: string;
  endsAt: string;
  serverTime: string;
}

export type FlashSaleProductsResponse = Schemas['FlashSaleProductCardPageResponseDto'];
export type FlashSaleProductItem = FlashSaleProductsResponse['data'][number];

// Featured Products & Catalog Card
export type ProductCardPageResponse = Schemas['ProductCardPageResponseDto'];
export type ProductCardItem = ProductCardPageResponse['data'][number];

// Vendors
export type VendorCardPageResponse = Schemas['VendorCardPageResponseDto'];
export type VendorCardItem = VendorCardPageResponse['data'][number];

// Stories
export type PublicStoriesPageResponse = Schemas['PublicStoriesPageResponseDto'];
export type StoryCardItem = PublicStoriesPageResponse['data'][number];
export type StoryDetailItem = Schemas['PublicStoryDetailResponseDto']['data'];
export type StoriesPageMeta = PublicStoriesPageResponse['meta'];

// Recommendations
export type ProductRecommendationsResponse = Schemas['ProductRecommendationsResponseDto'];
export type RecommendationProductItem = ProductRecommendationsResponse['data'][number];
export type RecommendationMeta = ProductRecommendationsResponse['meta'];

// Interactions & Sessions
export type RecordProductInteractionsDto = Schemas['RecordProductInteractionsDto'];
export type InteractionEvent = RecordProductInteractionsDto['events'][number];
export type BrowsingSessionResponse = Schemas['BrowsingSessionResponseDto'];

// Admin-managed home sections (plan/09 Q39). `flashSale` arrives as `unknown`
// because the contract renders a nullable object that way; it is restated here
// and narrowed in `use-home-sections.ts`.
type RawHomeSection = Schemas['PublicHomeSectionsResponseDto']['data'][number];
export type HomeSectionDisplayType = RawHomeSection['displayType'];
export interface HomeSectionFlashSale {
  campaign: FlashSaleCampaign;
  items: FlashSaleProductItem[];
}
export interface HomeSectionItem extends Omit<RawHomeSection, 'flashSale'> {
  flashSale: HomeSectionFlashSale | null;
}
