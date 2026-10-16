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
    <div className="shadow-xs mb-4 rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
      {/* 1. Vendor Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6F0E8] pb-3.5">
        <div className="flex items-center gap-2.5">
          {/* Vendor items checkbox */}
          <input
            type="checkbox"
            checked={group.allVendorItemsSelected}
            onChange={handleToggleVendorItems}
            disabled={toggleSelectionMutation.isPending}
            className="h-4 w-4 rounded border-gray-300 text-[#1E6915] focus:ring-[#1E6915]/30 focus:ring-offset-0"
          />

          <Store className="h-4 w-4 text-[#1E6915]" />

          {/* Vendor Name */}
          <Link
            to={`/vendors/${group.vendor.slug}`}
            className="text-sm font-bold text-[#151E19] transition-colors hover:text-[#1E6915]"
          >
            {group.vendor.name}
          </Link>

          {/* Province */}
          {group.vendor.provinceName && (
            <span className="text-2xs rounded-md border border-emerald-100 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">
              {group.vendor.provinceName}
            </span>
          )}
        </div>

        {/* Link: Gom thêm hàng cùng HTX */}
        <Link
          to={`/vendors/${group.vendor.slug}`}
          className="flex items-center gap-1 text-xs font-semibold text-[#1E6915] hover:underline"
        >
          <span>{t('vendor.viewMore')}</span>
          <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      {/* 2. Items List */}
      <div className="divide-y divide-[#E6F0E8]">
        {group.items.map((item) => (
          <CartItemRow key={item.id} item={item} />
        ))}
      </div>

      {/* 3. Vendor Footer: Shipping Estimation & Vendor Voucher */}
      <div className="mt-3.5 flex flex-col gap-3 rounded-xl bg-[#F7F9F8] p-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Estimated shipping fee */}
        <div className="flex items-center gap-2 text-xs text-[#66736B]">
          <Truck className="h-4 w-4 shrink-0 text-[#1E6915]" />
          <span>
            {t('vendor.shippingEstimate')}{' '}
            <strong className="font-bold text-gray-900">
              {quote.estimatedShippingFeeMinor > 0
                ? formatVnd(quote.estimatedShippingFeeMinor)
                : quote.rawSubtotalMinor > 0
                  ? t('vendor.freeShip')
                  : '0₫'}
            </strong>
          </span>
          {quote.totalWeightGrams > 0 && (
            <span className="text-2xs text-gray-400">
              ({(quote.totalWeightGrams / 1000).toFixed(1)}kg)
            </span>
          )}
        </div>

        {/* Vendor Voucher Trigger or Applied Chip */}
        <div className="flex items-center gap-2">
          {appliedVoucher ? (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1 text-xs">
              <Tag className="h-3.5 w-3.5 text-[#A43700]" />
              <span className="font-semibold text-amber-900">
                {appliedVoucher.code}: -{formatVnd(appliedVoucher.discountAmountMinor)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsVoucherModalOpen(true);
                }}
                className="text-2xs ml-1 font-bold text-[#A43700] hover:underline"
              >
                {t('vendor.changeVoucher')}
              </button>
              <button
                type="button"
                onClick={handleRemoveVoucher}
                disabled={applyVoucherMutation.isPending}
                className="ml-0.5 text-gray-400 transition-colors hover:text-red-600"
                title={t('vendor.remove')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIsVoucherModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-lg border border-dashed border-[#A43700]/30 bg-amber-50/50 px-3 py-1.5 text-xs font-semibold text-[#A43700] transition-colors hover:border-[#A43700] hover:bg-amber-100/60"
            >
              <Tag className="h-3.5 w-3.5 text-[#A43700]" />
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
