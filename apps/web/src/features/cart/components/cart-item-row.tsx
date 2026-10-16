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
        !isAvailable && 'rounded-xl bg-amber-50/40 px-2.5',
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
            className="h-4 w-4 rounded border-gray-300 text-[#1E6915] focus:ring-[#1E6915]/30 focus:ring-offset-0"
          />
        </div>

        {/* Thumbnail Image */}
        <Link
          to={`/products/${item.productSlug}`}
          className="bg-surface-subtle relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-gray-100"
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
            <div className="flex h-full w-full items-center justify-center bg-gray-50 text-xs text-gray-400">
              <Package className="h-6 w-6 stroke-[1.5]" />
            </div>
          )}

          {item.isFlashSaleApplied && (
            <div className="shadow-xs absolute left-1 top-1 flex items-center gap-0.5 rounded-sm bg-red-600 px-1 py-0.5 text-[9px] font-bold text-white">
              <Zap className="h-2.5 w-2.5 fill-white" />
              <span>FLASH</span>
            </div>
          )}
        </Link>

        {/* Product Details */}
        <div className="flex min-w-0 flex-1 flex-col pr-2">
          <Link
            to={`/products/${item.productSlug}`}
            className="truncate text-sm font-semibold text-[#151E19] transition-colors hover:text-[#1E6915]"
            title={item.productName}
          >
            {item.productName}
          </Link>

          {/* OCOP Dynamic Attributes */}
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#66736B]">
            {item.formattedVariantAttributes ? (
              <span className="text-2xs inline-block rounded-md bg-gray-100 px-2 py-0.5 font-medium text-gray-700">
                {item.formattedVariantAttributes}
              </span>
            ) : item.variantName ? (
              <span className="text-2xs inline-block rounded-md bg-gray-100 px-2 py-0.5 font-medium text-gray-700">
                {item.variantName}
              </span>
            ) : null}

            {item.unitLabel && (
              <span className="text-2xs text-gray-500">
                • {t('item.unit')} {item.unitLabel}
              </span>
            )}
          </div>

          <div className="mt-1 text-[11px] text-[#66736B]/80">
            {t('item.sku')} <span className="font-mono">{item.sku}</span>
          </div>

          {/* Stock / Availability Badges */}
          {isOutOfStock && (
            <span className="text-2xs mt-1.5 inline-flex w-fit items-center rounded-md border border-red-200 bg-red-50 px-2 py-0.5 font-bold text-red-700">
              {t('item.status.outOfStock')}
            </span>
          )}
          {isInsufficient && (
            <span className="text-2xs mt-1.5 inline-flex w-fit items-center rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-bold text-amber-800">
              {t('item.status.insufficientStock', { stock: item.stockQuantity })}
            </span>
          )}
          {isUnavailable && (
            <span className="text-2xs mt-1.5 inline-flex w-fit items-center rounded-md bg-gray-100 px-2 py-0.5 font-bold text-gray-600">
              {t('item.status.unavailable')}
            </span>
          )}
        </div>
      </div>

      {/* 2. Middle & Right: Unit Price + Quantity Stepper + Line Total + Remove */}
      <div className="flex items-center justify-between gap-4 pl-7 sm:justify-end sm:pl-0">
        {/* Unit Price */}
        <div className="shrink-0 text-right sm:w-28">
          <div className="text-sm font-bold text-[#1E6915]">{formatVnd(item.unitPriceMinor)}</div>
          {item.isFlashSaleApplied && item.originalUnitPriceMinor > item.unitPriceMinor ? (
            <div className="text-2xs text-gray-400 line-through">
              {formatVnd(item.originalUnitPriceMinor)}
            </div>
          ) : (
            <div className="text-2xs text-[#66736B]">{t('item.originalPriceLabel')}</div>
          )}
        </div>

        {/* Stepper */}
        <div className="flex items-center rounded-lg border border-[#E6F0E8] bg-white">
          <button
            type="button"
            onClick={handleDecreaseQuantity}
            disabled={item.quantity <= 1 || updateItemMutation.isPending}
            className="flex h-8 w-8 items-center justify-center rounded-l-lg text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="Decrease quantity"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="flex h-8 w-10 select-none items-center justify-center text-xs font-bold text-[#151E19]">
            {item.quantity}
          </span>
          <button
            type="button"
            onClick={handleIncreaseQuantity}
            disabled={
              item.quantity >= item.stockQuantity || !isAvailable || updateItemMutation.isPending
            }
            className="flex h-8 w-8 items-center justify-center rounded-r-lg text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
            aria-label="Increase quantity"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>

        {/* Line Total */}
        <div className="w-24 shrink-0 text-right text-sm font-bold text-[#151E19]">
          {formatVnd(item.lineTotalMinor)}
        </div>

        {/* Remove button */}
        <button
          type="button"
          onClick={handleRemove}
          disabled={removeItemMutation.isPending}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
          title={t('item.deleteTooltip')}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
