import { MapPin, ShoppingCart, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useRecordInteraction } from '@/features/home/api';
import type { FlashSaleProductItem, ProductCardItem } from '@/features/home/types';
import { cn } from '@/lib/utils';

import { OcopBadge } from './ocop-badge';
import { formatVnd } from './price-display';

export type ProductCardData = ProductCardItem | FlashSaleProductItem['product'];

export interface ProductCardProps {
  product: ProductCardData;
  salePriceMinor?: number | undefined;
  discountPercent?: number | undefined;
  trackingSource?: 'HOME_FEATURED' | 'HOME_RECOMMENDATIONS' | 'HOME_FLASH_SALE' | undefined;
  className?: string | undefined;
}

export function ProductCard({
  product,
  salePriceMinor,
  discountPercent,
  trackingSource = 'HOME_FEATURED',
  className,
}: ProductCardProps) {
  const { t } = useTranslation('home');
  const [imageError, setImageError] = useState(false);
  const recordMutation = useRecordInteraction();

  const basePrice = 'priceMinor' in product ? product.priceMinor : 0;
  const effectivePrice = salePriceMinor ?? basePrice;
  const originalPrice = salePriceMinor ? basePrice : undefined;

  const handleClick = () => {
    recordMutation.mutate({
      productId: product.id,
      eventType: 'PRODUCT_CLICK',
      source: trackingSource,
    });
  };

  // Safe thumbnail object extraction
  const thumbObj =
    product.thumbnail && typeof product.thumbnail === 'object' && 'url' in product.thumbnail
      ? (product.thumbnail as { url: string; altText?: string })
      : null;

  const imageUrl = !imageError && thumbObj?.url ? thumbObj.url : null;

  // Safe origin object extraction
  const originObj =
    product.origin && typeof product.origin === 'object' && 'provinceName' in product.origin
      ? (product.origin as { provinceName: string; regionName?: string })
      : null;

  // Dynamic Rating and Sold calculation directly from backend DTO
  const ratingAvg =
    typeof product.ratingAverage === 'number'
      ? product.ratingAverage
      : Number(product.ratingAverage);
  const hasRating = !Number.isNaN(ratingAvg) && ratingAvg > 0;
  const soldCount = typeof product.soldCount === 'number' ? product.soldCount : 0;

  return (
    <div
      className={cn(
        'bg-background border-border/60 hover:border-primary/30 rounded-overlay hover:shadow-raised group relative flex flex-col overflow-hidden border transition-all duration-300 hover:-translate-y-1',
        className,
      )}
    >
      {/* 1. Image Container */}
      <Link
        to={`/products/${product.slug}`}
        onClick={handleClick}
        className="bg-muted relative aspect-square w-full overflow-hidden"
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={thumbObj?.altText ?? product.name}
            onError={() => {
              setImageError(true);
            }}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="text-muted-foreground flex h-full w-full flex-col items-center justify-center p-4">
            <ShoppingCart className="text-primary/40 size-10" />
            <span className="text-caption mt-2 text-center">{t('product.defaultAlt')}</span>
          </div>
        )}

        {/* Top-Left Sale Badge */}
        {discountPercent !== undefined && discountPercent > 0 && (
          <span className="bg-terracotta shadow-xs text-label absolute left-2.5 top-2.5 rounded px-2 py-0.5 font-bold text-white">
            -{discountPercent}%
          </span>
        )}

        {/* Top-Right OCOP Badge */}
        <div className="absolute right-2.5 top-2.5">
          <OcopBadge stars={product.ocopStarRating} variant="figma-compact" />
        </div>
      </Link>

      {/* 2. Product Meta Info */}
      <div className="flex flex-1 flex-col pb-3 pt-2.5">
        {/* Title */}
        <h3 className="text-foreground group-hover:text-primary text-body line-clamp-1 px-3 font-semibold transition-colors">
          <Link to={`/products/${product.slug}`} onClick={handleClick}>
            {product.name}
          </Link>
        </h3>

        {/* Origin & Rating row */}
        <div className="text-muted-foreground text-caption mt-1 flex items-center justify-between px-3">
          <div className="flex max-w-[65%] items-center gap-1 truncate">
            <MapPin className="text-primary size-3 shrink-0" />
            <span className="truncate">
              {originObj?.provinceName ?? t('product.originFallback')}
            </span>
          </div>
          {hasRating && (
            <div className="text-ocop-star flex items-center gap-0.5 font-medium">
              <Star className="size-3 fill-current" />
              <span>{ratingAvg.toFixed(1)}</span>
            </div>
          )}
        </div>

        {/* Price & Sold row */}
        <div className="mt-2 flex items-baseline justify-between px-3">
          <div className="flex flex-wrap items-baseline gap-1.5">
            <span className="text-terracotta text-body sm:text-body font-bold">
              {formatVnd(effectivePrice)}
            </span>
            {originalPrice !== undefined && (
              <span className="text-muted-foreground text-caption line-through">
                {formatVnd(originalPrice)}
              </span>
            )}
          </div>
          {soldCount > 0 && (
            <span className="text-muted-foreground text-caption shrink-0">
              {t('product.sold', {
                count: soldCount >= 1000 ? `${(soldCount / 1000).toFixed(1)}k` : String(soldCount),
              })}
            </span>
          )}
        </div>

        {/* Add to Cart Button (Figma matching) */}
        <div className="mt-3 px-3">
          <Link
            to={`/products/${product.slug}`}
            onClick={handleClick}
            className="bg-primary-light text-primary hover:bg-primary rounded-surface text-label flex w-full items-center justify-center gap-1.5 py-2 font-semibold transition-colors hover:text-white"
          >
            <ShoppingCart className="size-3.5" />
            <span>{t('product.addToCart')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
