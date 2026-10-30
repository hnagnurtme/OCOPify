import { ArrowRight, PackagePlus, Sparkles, Store, Tag, Truck, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useApplyVendorVoucher, useToggleCartSelection } from '@/features/cart/api';
import type { CalculatedVendorGroup } from '@/features/cart/types';
import { formatVnd } from '@/features/home';
import { useToast } from '@/shared/ui';

import { CartItemRow } from './cart-item-row';
import { VendorQuickBundleDrawer } from './vendor-quick-bundle-drawer';
import { VendorVoucherModal } from './vendor-voucher-modal';

interface CartVendorGroupCardProps {
  group: CalculatedVendorGroup;
}

export function CartVendorGroupCard({ group }: CartVendorGroupCardProps) {
  const { t } = useTranslation('cart');
  const { showToast } = useToast();
  const toggleSelectionMutation = useToggleCartSelection();
  const applyVoucherMutation = useApplyVendorVoucher();

  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [isQuickBundleOpen, setIsQuickBundleOpen] = useState(false);

  const quote = group.subOrderQuote;
  const upsell = quote.shippingUpsell;
  const appliedVoucher = quote.appliedVendorVoucher;

  const handleToggleVendorItems = () => {
    toggleSelectionMutation.mutate({
      scope: 'VENDOR',
      vendorId: group.vendor.id,
      isSelected: !group.allVendorItemsSelected,
    });
  };

  const handleRemoveVoucher = () => {
    applyVoucherMutation.mutate(
      {
        vendorId: group.vendor.id,
        code: null,
      },
      {
        onSuccess: () => {
          showToast({
            type: 'info',
            message: t('vendor.removedSuccess', { vendorName: group.vendor.name }),
          });
        },
      },
    );
  };

  return (
    <div className="shadow-xs rounded-overlay border-border mb-4 border bg-white p-4 sm:p-5">
      {/* 1. Vendor Header */}
      <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b pb-3.5">
        <div className="flex items-center gap-2.5">
          {/* Vendor items checkbox */}
          <input
            type="checkbox"
            checked={group.allVendorItemsSelected}
            onChange={handleToggleVendorItems}
            disabled={toggleSelectionMutation.isPending}
            className="border-border-strong text-primary focus:ring-primary/30 size-4 rounded focus:ring-offset-0"
          />

          <Store className="text-primary size-4" />

          {/* Vendor Name */}
          <Link
            to={`/vendors/${group.vendor.slug}`}
            className="text-body text-foreground hover:text-primary font-bold transition-colors"
          >
            {group.vendor.name}
          </Link>

          {/* Province */}
          {group.vendor.provinceName && (
            <span className="text-caption rounded-control border-primary-light bg-primary-subtle text-primary border px-2 py-0.5 font-medium">
              {group.vendor.provinceName}
            </span>
          )}
        </div>

        {/* Action Buttons: Bundle more & View shop */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-testid={`toggle-vendor-quick-bundle-${group.vendor.id}`}
            onClick={() => {
              setIsQuickBundleOpen((prev) => !prev);
            }}
            className="text-label text-primary hover:text-primary-hover flex items-center gap-1.5 font-semibold transition-colors"
          >
            <PackagePlus className="size-3.5" />
            <span>{isQuickBundleOpen ? t('vendor.closeBundle') : t('vendor.bundleMore')}</span>
          </button>

          <Link
            to={`/vendors/${group.vendor.slug}`}
            className="text-caption text-muted-foreground hover:text-primary flex items-center gap-1 font-medium transition-colors hover:underline"
          >
            <span>{t('vendor.viewMore')}</span>
            <ArrowRight className="size-3" />
          </Link>
        </div>
      </div>

      {/* 2. Items List */}
      <div className="divide-border divide-y">
        {group.items.map((item) => (
          <CartItemRow key={item.id} item={item} />
        ))}
      </div>

      {/* 3. Cooperative Shipping Upsell Banner */}
      <div
        data-testid={`shipping-upsell-banner-${group.vendor.id}`}
        className="mt-3.5 rounded-xl border border-emerald-200/70 bg-emerald-50/50 p-3 sm:p-3.5"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 shrink-0 text-emerald-600" />
            <span
              data-testid={`shipping-upsell-message-${group.vendor.id}`}
              className="text-xs font-medium text-emerald-900"
            >
              {upsell.isQualified
                ? t('vendor.upsellQualified', {
                    discount: formatVnd(upsell.discountRewardMinor),
                  })
                : t('vendor.upsellMessage', {
                    amount: formatVnd(upsell.remainingMinor),
                    discount: formatVnd(upsell.discountRewardMinor),
                  })}
            </span>
          </div>

          {upsell.freeWeightCapacityGrams > 0 && quote.totalWeightGrams > 0 && (
            <span
              data-testid={`shipping-upsell-weight-cap-${group.vendor.id}`}
              className="inline-flex items-center rounded-md border border-emerald-300/60 bg-emerald-100/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-800"
            >
              {t('vendor.freeWeightCapacity', {
                weight: upsell.freeWeightCapacityGrams,
              })}
            </span>
          )}
        </div>

        {/* Progress bar */}
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/60">
          <div
            role="progressbar"
            data-testid={`shipping-upsell-progress-${group.vendor.id}`}
            aria-valuenow={upsell.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-full rounded-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${String(Math.min(100, Math.max(0, upsell.progressPercent)))}%` }}
          />
        </div>
      </div>

      {/* 4. Quick Bundle Drawer (Accordion) */}
      <VendorQuickBundleDrawer
        isOpen={isQuickBundleOpen}
        vendorId={group.vendor.id}
        vendorSlug={group.vendor.slug}
        vendorName={group.vendor.name}
        existingProductIds={group.items.map((i) => i.productId)}
      />

      {/* 5. Vendor Footer: Shipping Estimation & Vendor Voucher */}
      <div className="rounded-overlay bg-background mt-3.5 flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Estimated shipping fee */}
        <div className="text-label text-muted-foreground flex items-center gap-2">
          <Truck className="text-primary size-4 shrink-0" />
          <span>
            {t('vendor.shippingEstimate')}{' '}
            <strong className="text-foreground font-bold">
              {quote.estimatedShippingFeeMinor > 0
                ? formatVnd(quote.estimatedShippingFeeMinor)
                : quote.rawSubtotalMinor > 0
                  ? t('vendor.freeShip')
                  : '0₫'}
            </strong>
          </span>
          {quote.totalWeightGrams > 0 && (
            <span className="text-caption text-muted-foreground">
              ({(quote.totalWeightGrams / 1000).toFixed(1)}kg)
            </span>
          )}
        </div>

        {/* Vendor Voucher Trigger or Applied Chip */}
        <div className="flex items-center gap-2">
          {appliedVoucher ? (
            <div className="rounded-surface border-terracotta/30 bg-terracotta-light/80 text-label flex items-center gap-2 border px-2.5 py-1">
              <Tag className="text-terracotta size-3.5" />
              <span className="text-terracotta font-semibold">
                {appliedVoucher.code}: -{formatVnd(appliedVoucher.discountAmountMinor)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsVoucherModalOpen(true);
                }}
                className="text-caption text-terracotta ml-1 font-bold hover:underline"
              >
                {t('vendor.changeVoucher')}
              </button>
              <button
                type="button"
                onClick={handleRemoveVoucher}
                disabled={applyVoucherMutation.isPending}
                className="text-muted-foreground hover:text-destructive ml-0.5 transition-colors"
                title={t('vendor.remove')}
              >
                <X className="size-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIsVoucherModalOpen(true);
              }}
              className="rounded-surface border-terracotta/30 bg-terracotta-light/50 text-label text-terracotta hover:border-terracotta hover:bg-terracotta-light flex items-center gap-1.5 border border-dashed px-3 py-1.5 font-semibold transition-colors"
            >
              <Tag className="text-terracotta size-3.5" />
              <span>{t('vendor.voucherPlaceholder')}</span>
            </button>
          )}
        </div>
      </div>

      <VendorVoucherModal
        isOpen={isVoucherModalOpen}
        onClose={() => {
          setIsVoucherModalOpen(false);
        }}
        vendorId={group.vendor.id}
        vendorName={group.vendor.name}
        currentAppliedCode={appliedVoucher?.code}
        rawSubtotalMinor={quote.rawSubtotalMinor}
      />
    </div>
  );
}
