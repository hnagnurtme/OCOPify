import type { paths } from '@repo/api-contract';

export const CATALOG_ENDPOINTS = {
  PRODUCTS: '/api/v1/products',
  PRODUCT_FACETS: '/api/v1/products/facets',
  CATEGORIES: '/api/v1/categories',
  REGIONS: '/api/v1/regions',
  PROVINCES: '/api/v1/provinces',
  TRENDING_SEARCHES: '/api/v1/trending-searches',
} as const satisfies Record<string, keyof paths>;
