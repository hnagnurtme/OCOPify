import { type z } from 'zod';

import { type flashSaleProducts } from '@/core/database/schema/flash-sale-products.js';
import { type flashSales } from '@/core/database/schema/flash-sales.js';
import { type ProductCard } from '@/modules/products/index.js';

import {
  type AdminFlashSaleDetailSchema,
  type AdminFlashSaleEntrySchema,
  type AdminFlashSaleSummarySchema,
  type FlashSaleProductCardSchema,
  type PublicFlashSaleCampaignSchema,
} from './promotions.response.js';

export type FlashSaleEntity = typeof flashSales.$inferSelect;
export type FlashSaleProductEntity = typeof flashSaleProducts.$inferSelect;

export type PublicFlashSaleCampaign = z.infer<typeof PublicFlashSaleCampaignSchema>;
export type FlashSaleProductCard = z.infer<typeof FlashSaleProductCardSchema>;
export type AdminFlashSaleSummary = z.infer<typeof AdminFlashSaleSummarySchema>;
export type AdminFlashSaleDetail = z.infer<typeof AdminFlashSaleDetailSchema>;
export type AdminFlashSaleEntry = z.infer<typeof AdminFlashSaleEntrySchema>;

/**
 * Tính phần trăm giảm giá chuẩn xác bằng số nguyên (floor division)
 */
export function calculateDiscountPercent(
  regularPriceMinor: number | bigint,
  salePriceMinor: number | bigint,
): number {
  const regular = BigInt(regularPriceMinor);
  const sale = BigInt(salePriceMinor);

  if (regular <= 0n || sale >= regular) {
    return 0;
  }

  return Number(((regular - sale) * 100n) / regular);
}

/** Chuyển đổi chiến dịch sang DTO công khai */
export function toPublicCampaign(
  entity: FlashSaleEntity,
  serverTime: Date = new Date(),
): PublicFlashSaleCampaign {
  return {
    id: entity.id,
    name: entity.name,
    slug: entity.slug,
    startsAt: entity.startsAt.toISOString(),
    endsAt: entity.endsAt.toISOString(),
    serverTime: serverTime.toISOString(),
  };
}

/** Chuyển đổi bản ghi entry sang FlashSaleProductCard công khai */
export function toFlashSaleProductCard(
  entry: FlashSaleProductEntity,
  variant: {
    variantName: string;
    regularPriceMinor: number;
    currencyCode: string;
  },
  productCard: ProductCard,
): FlashSaleProductCard {
  const salePrice = Number(entry.priceMinor);
  const regularPrice = variant.regularPriceMinor;
  const discountPercent = calculateDiscountPercent(regularPrice, salePrice);

  const productSummary = {
    id: productCard.id,
    slug: productCard.slug,
    name: productCard.name,
    summary: productCard.summary,
    thumbnail: productCard.thumbnail,
    origin: productCard.origin,
    vendor: productCard.vendor,
    ocopStarRating: productCard.ocopStarRating,
    soldCount: productCard.soldCount,
    ratingAverage: productCard.ratingAverage,
    ratingCount: productCard.ratingCount,
  };

  return {
    id: entry.id,
    product: productSummary,
    variantId: entry.variantId,
    variantName: variant.variantName,
    regularPriceMinor: regularPrice,
    salePriceMinor: salePrice,
    currencyCode: entry.currencyCode,
    discountPercent,
  };
}

/** Chuyển đổi sang AdminFlashSaleSummary */
export function toAdminFlashSaleSummary(
  entity: FlashSaleEntity,
  entryCount: number,
): AdminFlashSaleSummary {
  return {
    id: entity.id,
    name: entity.name,
    slug: entity.slug,
    startsAt: entity.startsAt.toISOString(),
    endsAt: entity.endsAt.toISOString(),
    status: entity.status,
    publishedAt: entity.publishedAt ? entity.publishedAt.toISOString() : null,
    entryCount,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}

/** Chuyển đổi sang AdminFlashSaleEntry */
export function toAdminFlashSaleEntry(
  entry: FlashSaleProductEntity,
  variant: {
    id: string;
    name: string;
    sku: string;
    priceMinor: number | bigint;
    currencyCode: string;
  },
  product: {
    id: string;
    name: string;
    slug: string;
  },
): AdminFlashSaleEntry {
  const regularPrice = Number(variant.priceMinor);
  const salePrice = Number(entry.priceMinor);
  const discountPercent = calculateDiscountPercent(regularPrice, salePrice);

  return {
    id: entry.id,
    flashSaleId: entry.flashSaleId,
    variantId: entry.variantId,
    variantName: variant.name,
    variantSku: variant.sku,
    productId: product.id,
    productName: product.name,
    productSlug: product.slug,
    regularPriceMinor: regularPrice,
    salePriceMinor: salePrice,
    currencyCode: entry.currencyCode,
    discountPercent,
    sortOrder: entry.sortOrder,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
  };
}

/** Chuyển đổi sang AdminFlashSaleDetail */
export function toAdminFlashSaleDetail(
  entity: FlashSaleEntity,
  entries: AdminFlashSaleEntry[],
): AdminFlashSaleDetail {
  return {
    id: entity.id,
    name: entity.name,
    slug: entity.slug,
    startsAt: entity.startsAt.toISOString(),
    endsAt: entity.endsAt.toISOString(),
    status: entity.status,
    publishedAt: entity.publishedAt ? entity.publishedAt.toISOString() : null,
    entries,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  };
}
