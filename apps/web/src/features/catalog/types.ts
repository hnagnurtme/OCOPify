import type { components } from '@repo/api-contract';

export type ProductCardPageResponseDto = components['schemas']['ProductCardPageResponseDto'];
export type ProductCardDto = ProductCardPageResponseDto['data'][number];
export type ProductFacetsDto = components['schemas']['ProductFacetsResponseDto']['data'];

export type CatalogSortOption =
  'publishedAt' | 'price' | 'featuredOrder' | 'ocopRating' | 'ratingAverage' | 'soldCount';

export interface CatalogFilterState {
  q: string;
  category: string;
  region: string;
  provinces: string[];
  stars: (3 | 4 | 5)[];
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  sort: CatalogSortOption;
  order: 'asc' | 'desc';
  page: number;
  view: 'grid' | 'list';
}

export interface QuickPriceChip {
  id: string;
  label: string;
  min?: number | undefined;
  max?: number | undefined;
}

export const QUICK_PRICE_CHIPS: QuickPriceChip[] = [
  { id: 'under-200k', label: 'Dưới 200k', min: 0, max: 200_000 },
  { id: '200k-1000k', label: '200k - 1.000k', min: 200_000, max: 1_000_000 },
  { id: '1000k-2000k', label: '1.000k - 2.000k', min: 1_000_000, max: 2_000_000 },
  { id: 'above-2000k', label: 'Trên 2.000k', min: 2_000_000, max: undefined },
];
