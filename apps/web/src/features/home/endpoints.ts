import type { paths } from '@repo/api-contract';

export const HOME_ENDPOINTS = {
  BANNERS: '/api/v1/banners',
  CATEGORIES: '/api/v1/categories',
  REGIONS: '/api/v1/regions',
  PROVINCES: '/api/v1/provinces',
  PROVINCES_MAP_STATS: '/api/v1/provinces/map-stats',
  FLASH_SALES_CURRENT: '/api/v1/flash-sales/current',
  FLASH_SALES_PRODUCTS: '/api/v1/flash-sales/{id}/products',
  PRODUCTS: '/api/v1/products',
  VENDORS: '/api/v1/vendors',
  STORIES: '/api/v1/stories',
  STORY_DETAIL: '/api/v1/stories/{slug}',
  RECOMMENDATIONS_PRODUCTS: '/api/v1/recommendations/products',
  RECOMMENDATIONS_INTERACTIONS: '/api/v1/recommendations/interactions',
  BROWSING_SESSIONS: '/api/v1/browsing-sessions',
  HOME_SECTIONS: '/api/v1/home-sections',
} as const satisfies Record<string, keyof paths>;
