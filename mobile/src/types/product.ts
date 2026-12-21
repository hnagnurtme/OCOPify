import type { components } from '@repo/api-contract';

export type PublicProduct = components['schemas']['ProductCardPageResponseDto']['data'][number];
export type ProductImage = PublicProduct['thumbnail'];
export type ProductDetail = components['schemas']['ProductDetailResponseDto']['data'];
