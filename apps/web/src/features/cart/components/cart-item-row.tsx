import { Minus, Package, Plus, Trash2, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useRemoveCartItem, useUpdateCartItem } from '@/features/cart/api';
import type { CalculatedItemQuote } from '@/features/cart/types';
import { formatVnd } from '@/features/home';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

interface CartItemRowProps {
  item: CalculatedItemQuote;
}

export function CartItemRow({ item }: CartItemRowProps) {
  const { t } = useTranslation('cart');
  const { showToast } = useToast();
  const updateItemMutation = useUpdateCartItem();
  const removeItemMutation = useRemoveCartItem();
  const [imageError, setImageError] = useState(false);

  const rawUrl = item.thumbnailUrl;
  const imageUrl = useMemo(() => {
    if (!rawUrl) return null;
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) return rawUrl;
    const cleanPath = rawUrl.replace(/^\/media\/media\//, 'media/').replace(/^\/media\//, 'media/');
    return `https://pub-1ed40b4236454a938805f8ca98050b53.r2.dev/${cleanPath}`;
  }, [rawUrl]);

  const isAvailable = item.availabilityStatus === 'AVAILABLE';
  const isOutOfStock = item.availabilityStatus === 'OUT_OF_STOCK';
  const isInsufficient = item.availabilityStatus === 'INSUFFICIENT_STOCK';
  const isUnavailable = item.availabilityStatus === 'UNAVAILABLE';

  const handleToggleSelect = () => {
    updateItemMutation.mutate({
      itemId: item.id,
      data: { isSelected: !item.isSelected },
    });
  };

  const handleDecreaseQuantity = () => {
    if (item.quantity <= 1 || updateItemMutation.isPending) return;
    updateItemMutation.mutate({
      itemId: item.id,
      data: { quantity: item.quantity - 1 },
    });
  };

  const handleIncreaseQuantity = () => {
    if (item.quantity >= item.stockQuantity || updateItemMutation.isPending) return;
    updateItemMutation.mutate({
      itemId: item.id,
      data: { quantity: item.quantity + 1 },
    });
  };

  const handleRemove = () => {
    removeItemMutation.mutate(item.id, {
      onSuccess: () => {
        showToast({
          type: 'success',
          message: t('item.removedSuccess', { name: item.productName }),
        });
      },
      onError: (err) => {
        showToast({
          type: 'error',
          message: err.message || t('item.removeError'),
        });
      },
    });
  };

  return (
    <div
      className={cn(
        'group flex flex-col gap-3 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between',
        !isAvailable && 'rounded-overlay bg-warning-light/40 px-2.5',
      )}
    >
      {/* 1. Left: Selection + Image + Product info */}
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {/* Checkbox */}
        <div className="pt-2">
          <input
            type="checkbox"
            checked={item.isSelected}
            onChange={handleToggleSelect}
            disabled={updateItemMutation.isPending}
            className="border-border-strong text-primary focus:ring-primary/30 size-4 rounded focus:ring-offset-0"
          />
        </div>

        {/* Thumbnail Image */}
        <Link
          to={`/products/${item.productSlug}`}
          className="bg-surface-subtle rounded-overlay border-border relative size-20 shrink-0 overflow-hidden border"
        >
          {imageUrl && !imageError ? (
            <img
              src={imageUrl}
              alt={item.productName}
              className="h-full w-full object-cover transition-transform group-hover:scale-105"
              onError={() => {
                setImageError(true);
              }}
            />
          ) : (
            <div className="bg-background text-label text-muted-foreground flex h-full w-full items-center justify-center">
              <Package className="size-6 stroke-[1.5]" />
            </div>
          )}

          {item.isFlashSaleApplied && (
            <div className="shadow-xs rounded-inner bg-destructive text-caption absolute left-1 top-1 flex items-center gap-0.5 px-1 py-0.5 font-bold text-white">
              <Zap className="size-2.5 fill-white" />
              <span>FLASH</span>
            </div>
          )}
        </Link>

        {/* Product Details */}
        <div className="flex min-w-0 flex-1 flex-col pr-2">
          <Link
            to={`/products/${item.productSlug}`}
            className="text-body text-foreground hover:text-primary truncate font-semibold transition-colors"
            title={item.productName}
          >
            {item.productName}
          </Link>

          {/* OCOP Dynamic Attributes */}
          <div className="text-label text-muted-foreground mt-1 flex flex-wrap items-center gap-1.5">
            {item.formattedVariantAttributes ? (
              <span className="text-caption rounded-control bg-muted text-muted-foreground inline-block px-2 py-0.5 font-medium">
                {item.formattedVariantAttributes}
              </span>
            ) : item.variantName ? (
              <span className="text-caption rounded-control bg-muted text-muted-foreground inline-block px-2 py-0.5 font-medium">
                {item.variantName}
              </span>
            ) : null}

            {item.unitLabel && (
              <span className="text-caption text-muted-foreground">
                • {t('item.unit')} {item.unitLabel}
              </span>
            )}
          </div>

          <div className="text-caption text-muted-foreground/80 mt-1">
            {t('item.sku')} <span className="font-mono">{item.sku}</span>
          </div>

          {/* Stock / Availability Badges */}
          {isOutOfStock && (
            <span className="text-caption rounded-control border-destructive-border bg-destructive-light text-destructive mt-1.5 inline-flex w-fit items-center border px-2 py-0.5 font-bold">
              {t('item.status.outOfStock')}
            </span>
          )}
          {isInsufficient && (
            <span className="text-caption rounded-control border-warning-border bg-warning-light text-warning mt-1.5 inline-flex w-fit items-center border px-2 py-0.5 font-bold">
              {t('item.status.insufficientStock', { stock: item.stockQuantity })}
            </span>
          )}
          {isUnavailable && (
            <span className="text-caption rounded-control bg-muted text-muted-foreground mt-1.5 inline-flex w-fit items-center px-2 py-0.5 font-bold">
              {t('item.status.unavailable')}
            </span>
          )}
        </div>
      </div>

      {/* 2. Middle & Right: Unit Price + Quantity Stepper + Line Total + Remove */}
      <div className="flex items-center justify-between gap-4 pl-7 sm:justify-end sm:pl-0">
        {/* Unit Price */}
        <div className="shrink-0 text-right sm:w-28">
          <div className="text-body text-primary font-bold">{formatVnd(item.unitPriceMinor)}</div>
          {item.isFlashSaleApplied && item.originalUnitPriceMinor > item.unitPriceMinor ? (
            <div className="text-caption text-muted-foreground line-through">
              {formatVnd(item.originalUnitPriceMinor)}
            </div>
          ) : (
            <div className="text-caption text-muted-foreground">{t('item.originalPriceLabel')}</div>
          )}
        </div>

        {/* Stepper */}
        <div className="rounded-surface border-border flex items-center border bg-white">
          <button
            type="button"
            onClick={handleDecreaseQuantity}
            disabled={item.quantity <= 1 || updateItemMutation.isPending}
            className="rounded-l-surface text-muted-foreground hover:bg-muted flex size-8 items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="Decrease quantity"
          >
            <Minus className="size-3" />
          </button>
          <span className="text-label text-foreground flex h-8 w-10 select-none items-center justify-center font-bold">
            {item.quantity}
          </span>
          <button
            type="button"
            onClick={handleIncreaseQuantity}
            disabled={
              item.quantity >= item.stockQuantity || !isAvailable || updateItemMutation.isPending
            }
            className="rounded-r-surface text-muted-foreground hover:bg-muted flex size-8 items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="Increase quantity"
          >
            <Plus className="size-3" />
          </button>
        </div>

        {/* Line Total */}
        <div className="text-body text-foreground w-24 shrink-0 text-right font-bold">
          {formatVnd(item.lineTotalMinor)}
        </div>

        {/* Remove button */}
        <button
          type="button"
          onClick={handleRemove}
          disabled={removeItemMutation.isPending}
          className="rounded-surface text-muted-foreground hover:bg-destructive-light hover:text-destructive flex size-8 items-center justify-center transition-colors disabled:opacity-30"
          title={t('item.deleteTooltip')}
        >
          <Trash2 className="size-4" />
        </button>
      </div>
    </div>
  );
}
