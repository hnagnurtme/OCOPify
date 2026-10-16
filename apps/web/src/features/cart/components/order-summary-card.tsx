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
    <div className="shadow-xs rounded-overlay border-border sticky top-24 border bg-white p-5">
      <h3 className="border-border text-body text-foreground border-b pb-3 font-bold">
        {t('summary.title')}
      </h3>

      {/* Breakdown */}
      <div className="text-label mt-4 space-y-3">
        {/* Merchandise subtotal */}
        <div className="text-muted-foreground flex items-center justify-between">
          <span>{t('summary.merchandiseSubtotal', { count: selectedItemCount })}</span>
          <span className="text-foreground font-semibold">
            {formatVnd(summary.rawMerchandiseSubtotalMinor)}
          </span>
        </div>

        {/* Shipping fee */}
        <div className="text-muted-foreground flex items-center justify-between">
          <span>{t('summary.shippingFee')}</span>
          <span className="text-foreground font-semibold">
            {summary.totalShippingFeeMinor > 0 ? formatVnd(summary.totalShippingFeeMinor) : '0₫'}
          </span>
        </div>

        {/* Platform Voucher Input or Applied Chip */}
        <div className="border-border border-t pt-1">
          <div className="text-caption text-muted-foreground mb-1.5 font-semibold">
            {t('summary.platformVoucher')}
          </div>

          {appliedVoucher ? (
            <div className="rounded-overlay border-primary-light bg-primary-subtle flex items-center justify-between border p-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <CheckCircle2 className="text-primary size-4 shrink-0" />
                <div className="truncate">
                  <div className="text-label text-primary font-bold">{appliedVoucher.code}</div>
                  <div className="text-caption text-primary truncate">{appliedVoucher.title}</div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-label text-primary font-bold">
                  -{formatVnd(appliedVoucher.discountAmountMinor)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsVoucherModalOpen(true);
                  }}
                  className="text-caption text-primary cursor-pointer font-bold hover:underline"
                >
                  {t('summary.changeVoucher')}
                </button>
                <button
                  type="button"
                  onClick={handleRemovePlatformVoucher}
                  disabled={applyPlatformVoucherMutation.isPending}
                  className="text-primary hover:text-destructive rounded p-0.5 transition-colors"
                  title={t('summary.removeVoucherTooltip')}
                >
                  <X className="size-3.5" />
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
              className="rounded-overlay border-primary/60 bg-primary-subtle/40 hover:border-primary hover:bg-primary-subtle group flex cursor-pointer items-center justify-between border border-dashed px-3.5 py-2.5 transition-all"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Ticket className="text-primary size-4 shrink-0" />
                <span className="text-label text-muted-foreground group-hover:text-primary truncate font-medium">
                  {t('summary.appliedPlatformVoucher')}
                </span>
              </div>
              <div className="text-caption text-primary flex shrink-0 items-center gap-1 font-bold">
                <span>{t('summary.selectVoucher')}</span>
                <ChevronRight className="size-3.5" />
              </div>
            </div>
          )}
        </div>

        {/* Total Discounts */}
        {summary.totalDiscountMinor > 0 && (
          <div className="text-primary flex items-center justify-between pt-1 font-semibold">
            <span>{t('summary.discounts')}</span>
            <span>-{formatVnd(summary.totalDiscountMinor)}</span>
          </div>
        )}
      </div>

      {/* Divider */}
      <div className="border-border my-4 border-t" />

      {/* Grand Total */}
      <div className="mb-4 flex items-baseline justify-between">
        <span className="text-body text-foreground font-bold">{t('summary.totalPayable')}</span>
        <span className="text-display text-terracotta font-extrabold tracking-tight">
          {formatVnd(summary.totalPayableMinor)}
        </span>
      </div>

      {/* CTA Button */}
      <button
        type="button"
        onClick={handleProceedToCheckout}
        disabled={!summary.canCheckout || selectedItemCount === 0}
        className="rounded-overlay bg-primary text-body shadow-raised hover:bg-primary-hover disabled:hover:bg-primary flex h-12 w-full items-center justify-center gap-2 font-bold text-white transition-all active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span>{t('summary.checkout')}</span>
      </button>

      {/* Helpful Hint if cannot checkout */}
      {selectedItemCount > 0 && !summary.canCheckout && (
        <p className="text-caption text-destructive mt-2 text-center font-medium">
          {t('summary.hasOutOfStockSelected')}
        </p>
      )}

      {/* Guarantee Notice */}
      <div className="text-caption text-muted-foreground mt-4 flex items-center justify-center gap-1.5">
        <ShieldCheck className="text-primary size-3.5 shrink-0" />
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
