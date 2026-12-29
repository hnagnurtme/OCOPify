import { Loader2, MapPin, QrCode, ShoppingCart, Star, Store } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { ProductCardDto } from '@/features/catalog/types';
import { cn } from '@/lib/utils';
import { Button } from '@/shared/ui';

export interface CatalogProductCardProps {
  product: ProductCardDto;
  view?: 'grid' | 'list' | undefined;
  onAddToCart?: (product: ProductCardDto) => void;
  isAdding?: boolean | undefined;
  className?: string | undefined;
}

function formatVnd(priceMinor: number): string {
  return `${priceMinor.toLocaleString('vi-VN')}đ`;
}

function getOcopBadgeConfig(star: number) {
  switch (star) {
    case 5:
      return {
        label: 'OCOP 5 Sao',
        fullLabel: 'OCOP 5 Sao Quốc Gia',
        className: 'bg-ocop-star text-white',
      };
    case 4:
      return {
        label: 'OCOP 4 Sao',
        fullLabel: 'OCOP 4 Sao Cấp Tỉnh',
        className: 'bg-primary text-white',
      };
    case 3:
    default:
      return {
        label: 'OCOP 3 Sao',
        fullLabel: 'OCOP 3 Sao Cấp Huyện',
        className: 'bg-terracotta text-white',
      };
  }
}

export function CatalogProductCard({
  product,
  view = 'grid',
  onAddToCart,
  isAdding = false,
  className,
}: CatalogProductCardProps) {
  const { t } = useTranslation('product');
  const [imageError, setImageError] = useState(false);

  const starConfig = getOcopBadgeConfig(product.ocopStarRating);

  const thumbObj =
    product.thumbnail && typeof product.thumbnail === 'object' && 'url' in product.thumbnail
      ? (product.thumbnail as { url: string; altText?: string })
      : null;
  const imageUrl = !imageError && thumbObj?.url ? thumbObj.url : null;

  const originObj =
    product.origin && typeof product.origin === 'object' && 'provinceName' in product.origin
      ? (product.origin as { provinceName: string; regionName?: string })
      : null;
  const originProvince = originObj?.provinceName ?? 'Việt Nam';
  const shortProvince = originProvince.replace(/^(Thành phố|Tỉnh)\s+/i, '');

  const price = product.priceMinor;
  const originalPrice =
    typeof product.originalPriceMinor === 'number' && product.originalPriceMinor > price
      ? product.originalPriceMinor
      : null;
  const hasDiscount = originalPrice !== null;
  const discountPercent =
    originalPrice !== null ? Math.round(((originalPrice - price) / originalPrice) * 100) : 0;

  const ratingAvg =
    typeof product.ratingAverage === 'number'
      ? product.ratingAverage
      : product.ratingAverage !== null
        ? Number(product.ratingAverage)
        : null;
  const hasRating = ratingAvg !== null && ratingAvg > 0;
  const soldCount = product.soldCount;
  const displaySold = soldCount >= 1000 ? `${(soldCount / 1000).toFixed(1)}k` : String(soldCount);

  const isList = view === 'list';

  return (
    <article
      className={cn(
        'bg-background border-border/60 hover:border-primary/40 rounded-surface hover:shadow-raised group relative flex overflow-hidden border transition-all duration-300',
        isList ? 'flex-col sm:flex-row' : 'flex-col',
        className,
      )}
    >
      {/* 1. Image Container */}
      <Link
        to={`/products/${product.slug}`}
        className={cn(
          'bg-muted relative block shrink-0 overflow-hidden',
          isList ? 'aspect-square w-full sm:aspect-square sm:w-64' : 'aspect-square w-full',
        )}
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
            <ShoppingCart className="text-primary/30 size-12" />
            <span className="text-caption mt-2 text-center">Nông sản OCOP</span>
          </div>
        )}

        {/* Top Badges Row: OCOP Star (Left) & Province Origin (Right) */}
        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-10 flex items-start justify-between gap-1.5">
          <span
            title={starConfig.fullLabel}
            className={cn(
              'rounded-control shadow-xs text-caption flex shrink-0 items-center gap-1 px-2.5 py-1 font-bold uppercase tracking-wider',
              starConfig.className,
            )}
          >
            <Star className="size-3 fill-current" />
            <span>{starConfig.label}</span>
          </span>

          <span
            title={originProvince}
            className="backdrop-blur-xs text-foreground shadow-2xs rounded-pill text-caption flex min-w-0 max-w-[50%] items-center gap-1 bg-white/85 px-2.5 py-0.5 font-semibold dark:bg-black/75"
          >
            <MapPin className="text-primary size-3 shrink-0" />
            <span className="truncate">{shortProvince}</span>
          </span>
        </div>

        {/* Bottom-Left Discount Badge */}
        {hasDiscount && (
          <div className="absolute bottom-2.5 left-2.5 z-10">
            <span className="bg-terracotta rounded-control shadow-xs text-caption px-2 py-0.5 font-bold text-white">
              -{String(discountPercent)}%
            </span>
          </div>
        )}
      </Link>

      {/* 2. Content Info */}
      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div className="flex flex-col gap-2">
          {/* Vendor Name */}
          <div className="text-muted-foreground text-caption flex items-center gap-1 truncate font-medium">
            <Store className="text-primary size-3.5 shrink-0" />
            <span className="truncate">{product.vendor.displayName}</span>
          </div>

          {/* Product Name */}
          <h3 className="text-body text-foreground group-hover:text-primary line-clamp-2 font-bold transition-colors">
            <Link to={`/products/${product.slug}`}>{product.name}</Link>
          </h3>

          {/* Rating & Sold count */}
          <div className="text-caption text-muted-foreground flex flex-wrap items-center gap-2">
            {hasRating ? (
              <div className="text-ocop-star flex items-center gap-1 font-bold">
                <Star className="size-3.5 fill-current" />
                <span>{ratingAvg.toFixed(1)}</span>
                <span className="text-muted-foreground font-normal">
                  ({t('purchase.reviews', { count: product.ratingCount })})
                </span>
              </div>
            ) : (
              <span>{t('purchase.noReviews')}</span>
            )}
            {soldCount > 0 && (
              <>
                <span className="text-border">•</span>
                <span>{t('purchase.sold', { count: displaySold })}</span>
              </>
            )}
          </div>
        </div>

        {/* 3. Price & Actions Bottom */}
        <div className="border-border/40 mt-4 flex flex-col gap-3 border-t pt-2">
          <div className="flex items-baseline gap-2">
            <span className="text-terracotta text-heading font-extrabold">{formatVnd(price)}</span>
            {originalPrice !== null && (
              <span className="text-muted-foreground text-caption line-through">
                {formatVnd(originalPrice)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="primary"
              disabled={isAdding}
              onClick={() => {
                onAddToCart?.(product);
              }}
              className="rounded-surface shadow-raised text-caption flex flex-1 items-center justify-center gap-1.5 py-2 font-bold disabled:opacity-70"
            >
              {isAdding ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Đang thêm...</span>
                </>
              ) : (
                <>
                  <ShoppingCart className="size-4" />
                  <span>Thêm vào giỏ</span>
                </>
              )}
            </Button>

            <Link
              to={`/products/${product.slug}`}
              className="border-border/60 hover:border-primary/40 text-muted-foreground hover:text-primary rounded-surface hover:bg-muted/60 flex size-9 cursor-pointer items-center justify-center border transition-colors"
              title="Xem thông tin truy xuất nguồn gốc tem OCOP"
            >
              <QrCode className="size-4" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
