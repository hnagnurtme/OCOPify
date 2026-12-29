import { ShoppingCart, Star, Zap } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { useAddToCart } from '@/features/cart';
import { formatVnd } from '@/features/home';
import type { ProductDetailItem, ProductVariantItem } from '@/features/products/types';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui/use-toast';

import { QuantityStepper } from './quantity-stepper';
import { VariantSelector } from './variant-selector';

export interface ProductPurchaseBoxProps {
  product: ProductDetailItem;
  onReviewsClick?: () => void;
}

export function ProductPurchaseBox({ product, onReviewsClick }: ProductPurchaseBoxProps) {
  const { t } = useTranslation('product');
  const { showToast } = useToast();
  const navigate = useNavigate();
  const addToCartMutation = useAddToCart();

  const defaultVariant = product.variants.find((v) => v.isDefault) ??
    product.variants[0] ?? {
      id: product.defaultVariantId,
      name: product.defaultVariantName,
      priceMinor: product.priceMinor,
      stockQuantity: 0,
      sku: 'DEFAULT',
      currencyCode: 'VND',
      isDefault: true,
    };

  const [selectedVariant, setSelectedVariant] = useState<ProductVariantItem>(defaultVariant);
  const [quantity, setQuantity] = useState(1);

  const activePrice = selectedVariant.priceMinor;
  const originalPrice = selectedVariant.originalPriceMinor
    ? Number(selectedVariant.originalPriceMinor)
    : undefined;

  const stock = selectedVariant.stockQuantity;
  const isOutOfStock = stock <= 0;

  const handleAddToCart = () => {
    if (isOutOfStock || addToCartMutation.isPending) return;
    addToCartMutation.mutate(
      {
        variantId: selectedVariant.id,
        quantity,
      },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: `${t('purchase.addedToCartSuccess')} (${selectedVariant.name} x${String(quantity)})`,
          });
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Không thể thêm sản phẩm vào giỏ hàng',
          });
        },
      },
    );
  };

  const handleBuyNow = () => {
    if (isOutOfStock || addToCartMutation.isPending) return;
    addToCartMutation.mutate(
      {
        variantId: selectedVariant.id,
        quantity,
        buyNow: true,
      },
      {
        onSuccess: () => {
          void navigate('/cart');
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Không thể tiến hành mua ngay',
          });
        },
      },
    );
  };

  const ratingAvg = product.ratingAverage ? Number(product.ratingAverage).toFixed(1) : null;
  const ratingTotal = product.ratingCount;

  return (
    <div className="flex flex-col space-y-4">
      {/* Top Badges Row */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-pill text-label border-ocop-star bg-ocop-star-light text-ocop-star-foreground inline-flex items-center gap-1.5 border px-3 py-1 font-bold">
          <span>⭐</span>
          <span>OCOP {product.ocopStarRating} Sao Quốc Gia</span>
        </span>
        {product.origin && (
          <span className="bg-muted/80 text-muted-foreground rounded-pill text-label inline-flex items-center gap-1.5 px-3 py-1 font-medium">
            <span>{product.origin.provinceName}</span>
          </span>
        )}
      </div>

      {/* Product Title */}
      <h1 className="text-foreground text-title sm:text-display font-bold tracking-tight">
        {product.name}
      </h1>

      {/* Ratings & Sold Row */}
      <div className="text-body flex flex-wrap items-center gap-3">
        {ratingAvg !== null && (
          <div className="text-ocop-star flex items-center gap-1">
            <span className="text-foreground font-extrabold">{ratingAvg}</span>
            <div className="flex items-center">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={cn(
                    'size-4',
                    star <= Math.round(Number(ratingAvg))
                      ? 'fill-ocop-star text-ocop-star'
                      : 'text-border',
                  )}
                />
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onReviewsClick}
          className="text-primary cursor-pointer font-medium transition-colors hover:underline"
        >
          {ratingAvg === null
            ? t('purchase.noReviews')
            : `(${t('purchase.reviews', { count: ratingTotal })})`}
        </button>

        {product.soldCount > 0 && (
          <>
            <span className="text-muted-foreground">•</span>
            <span className="text-muted-foreground">
              {t('purchase.sold', {
                count:
                  product.soldCount >= 1000
                    ? `${(product.soldCount / 1000).toFixed(1)}k`
                    : String(product.soldCount),
              })}
            </span>
          </>
        )}
      </div>

      {/* Price Banner */}
      <div className="bg-muted/40 rounded-overlay flex flex-wrap items-baseline gap-3 p-4">
        <span className="text-display text-primary font-extrabold">{formatVnd(activePrice)}</span>
        {originalPrice && originalPrice > activePrice && (
          <span className="text-muted-foreground text-body line-through">
            {formatVnd(originalPrice)}
          </span>
        )}
      </div>

      {/* Variant Selector */}
      {product.variants.length > 0 && (
        <VariantSelector
          variants={product.variants}
          selectedVariantId={selectedVariant.id}
          onSelect={(v) => {
            setSelectedVariant(v);
            if (quantity > v.stockQuantity) {
              setQuantity(1);
            }
          }}
        />
      )}

      {/* Quantity Stepper */}
      <QuantityStepper quantity={quantity} maxStock={stock} onChange={setQuantity} />

      {/* Action Buttons */}
      <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={isOutOfStock}
          className="rounded-overlay text-body border-primary-100 bg-primary-50 text-primary hover:bg-primary-100 disabled:hover:bg-primary-50 flex h-12 flex-1 items-center justify-center gap-2 border px-6 font-bold transition-all active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ShoppingCart className="size-4" />
          <span>{isOutOfStock ? t('purchase.outOfStock') : t('purchase.addToCart')}</span>
        </button>

        <button
          type="button"
          onClick={handleBuyNow}
          disabled={isOutOfStock}
          className="shadow-xs rounded-overlay text-body bg-primary hover:bg-primary-800 disabled:hover:bg-primary flex h-12 flex-1 items-center justify-center gap-2 px-6 font-bold text-white transition-all active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Zap className="size-4" />
          <span>{isOutOfStock ? t('purchase.outOfStock') : t('purchase.buyNow')}</span>
        </button>
      </div>
    </div>
  );
}
