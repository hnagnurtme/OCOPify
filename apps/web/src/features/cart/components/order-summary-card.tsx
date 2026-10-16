import { CheckCircle2, ChevronRight, ShieldCheck, Ticket, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { useApplyPlatformVoucher } from '@/features/cart/api';
import type { CalculatedCartSummary } from '@/features/cart/types';
import { formatVnd } from '@/features/home';
import { useToast } from '@/shared/ui';

import { PlatformVoucherModal } from './platform-voucher-modal';

interface OrderSummaryCardProps {
  summary: CalculatedCartSummary;
  selectedItemCount: number;
}

export function OrderSummaryCard({ summary, selectedItemCount }: OrderSummaryCardProps) {
  const { t } = useTranslation('cart');
  const { showToast } = useToast();
  const navigate = useNavigate();
  const applyPlatformVoucherMutation = useApplyPlatformVoucher();

  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);

  const appliedVoucher = summary.appliedPlatformVoucher;

  const handleRemovePlatformVoucher = () => {
    applyPlatformVoucherMutation.mutate(null, {
      onSuccess: () => {
        showToast({
          type: 'info',
          message: t('summary.removedVoucher'),
        });
      },
    });
  };

  const handleProceedToCheckout = () => {
    if (!summary.canCheckout || selectedItemCount === 0) {
      showToast({
        type: 'error',
        message: t('summary.mustSelectItems'),
      });
      return;
    }
    // Navigate to checkout
    showToast({
      type: 'success',
      message: t('summary.checkoutNavigating'),
    });
    void navigate('/checkout');
  };

  return (
    <div className="shadow-xs sticky top-24 rounded-2xl border border-gray-100 bg-white p-5">
      <h3 className="border-b border-[#E6F0E8] pb-3 text-base font-bold text-[#151E19]">
        {t('summary.title')}
      </h3>

      {/* Breakdown */}
      <div className="mt-4 space-y-3 text-xs">
        {/* Merchandise subtotal */}
        <div className="flex items-center justify-between text-[#66736B]">
          <span>{t('summary.merchandiseSubtotal', { count: selectedItemCount })}</span>
          <span className="font-semibold text-gray-900">
            {formatVnd(summary.rawMerchandiseSubtotalMinor)}
          </span>
        </div>

        {/* Shipping fee */}
        <div className="flex items-center justify-between text-[#66736B]">
          <span>{t('summary.shippingFee')}</span>
          <span className="font-semibold text-gray-900">
            {summary.totalShippingFeeMinor > 0 ? formatVnd(summary.totalShippingFeeMinor) : '0₫'}
          </span>
        </div>

        {/* Platform Voucher Input or Applied Chip */}
        <div className="border-t border-[#E6F0E8] pt-1">
          <div className="text-2xs mb-1.5 font-semibold text-gray-700">
            {t('summary.platformVoucher')}
          </div>

          {appliedVoucher ? (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <div className="truncate">
                  <div className="text-xs font-bold text-emerald-800">{appliedVoucher.code}</div>
                  <div className="text-2xs truncate text-emerald-700">{appliedVoucher.title}</div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-xs font-bold text-emerald-700">
                  -{formatVnd(appliedVoucher.discountAmountMinor)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsVoucherModalOpen(true);
                  }}
                  className="text-2xs cursor-pointer font-bold text-[#1E6915] hover:underline"
                >
                  {t('summary.changeVoucher')}
                </button>
                <button
                  type="button"
                  onClick={handleRemovePlatformVoucher}
                  disabled={applyPlatformVoucherMutation.isPending}
                  className="rounded p-0.5 text-emerald-600 transition-colors hover:text-red-600"
                  title={t('summary.removeVoucherTooltip')}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setIsVoucherModalOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsVoucherModalOpen(true);
                }
              }}
              className="group flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-[#1E6915]/60 bg-emerald-50/40 px-3.5 py-2.5 transition-all hover:border-[#1E6915] hover:bg-emerald-50"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Ticket className="h-4 w-4 shrink-0 text-[#1E6915]" />
                <span className="truncate text-xs font-medium text-gray-700 group-hover:text-[#1E6915]">
                  {t('summary.appliedPlatformVoucher')}
                </span>
              </div>
              <div className="text-2xs flex shrink-0 items-center gap-1 font-bold text-[#1E6915]">
                <span>{t('summary.selectVoucher')}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </div>
            </div>
          )}
        </div>

        {/* Total Discounts */}
        {summary.totalDiscountMinor > 0 && (
          <div className="flex items-center justify-between pt-1 font-semibold text-[#1E6915]">
            <span>{t('summary.discounts')}</span>
            <span>-{formatVnd(summary.totalDiscountMinor)}</span>
          </div>
        )}
      </div>

      {/* Divider */}
      <div className="my-4 border-t border-[#E6F0E8]" />

      {/* Grand Total */}
      <div className="mb-4 flex items-baseline justify-between">
        <span className="text-sm font-bold text-[#151E19]">{t('summary.totalPayable')}</span>
        <span className="text-3xl font-extrabold tracking-tight text-[#A43700]">
          {formatVnd(summary.totalPayableMinor)}
        </span>
      </div>

      {/* CTA Button */}
      <button
        type="button"
        onClick={handleProceedToCheckout}
        disabled={!summary.canCheckout || selectedItemCount === 0}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E6915] text-sm font-bold text-white shadow-sm transition-all hover:bg-[#165010] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-[#1E6915]"
      >
        <span>{t('summary.checkout')}</span>
      </button>

      {/* Helpful Hint if cannot checkout */}
      {selectedItemCount > 0 && !summary.canCheckout && (
        <p className="text-2xs mt-2 text-center font-medium text-red-600">
          {t('summary.hasOutOfStockSelected')}
        </p>
      )}

      {/* Guarantee Notice */}
      <div className="text-2xs mt-4 flex items-center justify-center gap-1.5 text-[#66736B]">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#1E6915]" />
        <span>{t('summary.checkoutNotice')}</span>
      </div>

      <PlatformVoucherModal
        isOpen={isVoucherModalOpen}
        onClose={() => {
          setIsVoucherModalOpen(false);
        }}
        currentAppliedCode={appliedVoucher?.code}
        rawMerchandiseSubtotal={summary.rawMerchandiseSubtotalMinor}
      />
    </div>
  );
}
