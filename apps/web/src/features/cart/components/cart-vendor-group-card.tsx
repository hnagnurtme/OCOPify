import { ArrowRight, Store, Tag, Truck, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useApplyVendorVoucher, useToggleCartSelection } from '@/features/cart/api';
import type { CalculatedVendorGroup } from '@/features/cart/types';
import { formatVnd } from '@/features/home';
import { useToast } from '@/shared/ui';

import { CartItemRow } from './cart-item-row';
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

  const quote = group.subOrderQuote;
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

        {/* Link: Gom thêm hàng cùng HTX */}
        <Link
          to={`/vendors/${group.vendor.slug}`}
          className="text-label text-primary flex items-center gap-1 font-semibold hover:underline"
        >
          <span>{t('vendor.viewMore')}</span>
          <ArrowRight className="size-3" />
        </Link>
      </div>

      {/* 2. Items List */}
      <div className="divide-border divide-y">
        {group.items.map((item) => (
          <CartItemRow key={item.id} item={item} />
        ))}
      </div>

      {/* 3. Vendor Footer: Shipping Estimation & Vendor Voucher */}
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
