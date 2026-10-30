import { Check, Info, Percent, Search, Tag, ThumbsUp, Ticket, Truck, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { useApplyPlatformVoucher, usePlatformVouchers } from '@/features/cart/api';
import type { PlatformVoucherItem } from '@/features/cart/types';
import {
  findBestChoiceVoucherId,
  sortVouchersByBestSavings,
} from '@/features/cart/utils/voucher-best-choice';
import { formatVnd } from '@/features/home';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

export interface PlatformVoucherModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentAppliedCode?: string | null | undefined;
  rawMerchandiseSubtotal: number;
  shippingFeeMinor?: number;
}

export function PlatformVoucherModal({
  isOpen,
  onClose,
  currentAppliedCode,
  rawMerchandiseSubtotal,
  shippingFeeMinor,
}: PlatformVoucherModalProps) {
  const { t } = useTranslation('cart');
  const { showToast } = useToast();
  const { data: vouchers = [], isLoading } = usePlatformVouchers();
  const applyVoucherMutation = useApplyPlatformVoucher();

  const [inputCode, setInputCode] = useState('');

  const effectiveShippingFee =
    typeof shippingFeeMinor === 'number' && shippingFeeMinor > 0 ? shippingFeeMinor : 30000;

  const bestChoiceShippingId = useMemo(() => {
    return findBestChoiceVoucherId(
      vouchers.filter((v) => v.voucherScope === 'SHIPPING_DISCOUNT'),
      effectiveShippingFee,
    );
  }, [vouchers, effectiveShippingFee]);

  const bestChoiceOrderId = useMemo(() => {
    return findBestChoiceVoucherId(
      vouchers.filter((v) => v.voucherScope === 'ORDER_DISCOUNT'),
      rawMerchandiseSubtotal,
    );
  }, [vouchers, rawMerchandiseSubtotal]);

  const shippingVouchers = useMemo(() => {
    const shipping = vouchers.filter((v) => v.voucherScope === 'SHIPPING_DISCOUNT');
    let list = shipping;
    if (inputCode.trim()) {
      const q = inputCode.trim().toLowerCase();
      list = shipping.filter(
        (v) =>
          v.code.toLowerCase().includes(q) ||
          v.title.toLowerCase().includes(q) ||
          Boolean(v.description?.toLowerCase().includes(q)),
      );
    }
    return sortVouchersByBestSavings(list, effectiveShippingFee);
  }, [vouchers, inputCode, effectiveShippingFee]);

  const orderVouchers = useMemo(() => {
    const order = vouchers.filter((v) => v.voucherScope === 'ORDER_DISCOUNT');
    let list = order;
    if (inputCode.trim()) {
      const q = inputCode.trim().toLowerCase();
      list = order.filter(
        (v) =>
          v.code.toLowerCase().includes(q) ||
          v.title.toLowerCase().includes(q) ||
          Boolean(v.description?.toLowerCase().includes(q)),
      );
    }
    return sortVouchersByBestSavings(list, rawMerchandiseSubtotal);
  }, [vouchers, inputCode, rawMerchandiseSubtotal]);

  const handleApplyCode = (code: string) => {
    if (!code.trim() || applyVoucherMutation.isPending) return;

    applyVoucherMutation.mutate(code.trim(), {
      onSuccess: () => {
        showToast({
          type: 'success',
          message: t('platformVoucherModal.appliedSuccess', {
            code: code.trim().toUpperCase(),
          }),
        });
        setInputCode('');
        onClose();
      },
      onError: (err) => {
        showToast({
          type: 'error',
          message: err.message || t('platformVoucherModal.applyError'),
        });
      },
    });
  };

  const handleRemoveVoucher = () => {
    if (applyVoucherMutation.isPending) return;
    applyVoucherMutation.mutate(null, {
      onSuccess: () => {
        showToast({
          type: 'success',
          message: t('platformVoucherModal.removedSuccess'),
        });
      },
    });
  };

  const handleSearchSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    handleApplyCode(inputCode);
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="backdrop-blur-xs fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
    >
      <div className="rounded-overlay shadow-overlay relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden bg-white">
        {/* Header */}
        <div className="border-border flex items-center justify-between border-b px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-overlay bg-primary-subtle text-primary flex size-9 items-center justify-center">
              <Ticket className="size-5" />
            </div>
            <div>
              <h2 className="text-body text-foreground font-bold">
                {t('platformVoucherModal.title')}
              </h2>
              <p className="text-label text-muted-foreground">
                {t('platformVoucherModal.subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-surface text-muted-foreground hover:bg-muted hover:text-muted-foreground p-1.5 transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Search & Direct Apply Bar */}
        <div className="border-border bg-background/70 border-b p-4">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="text-muted-foreground pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2" />
              <input
                type="text"
                value={inputCode}
                onChange={(e) => {
                  setInputCode(e.target.value.toUpperCase());
                }}
                placeholder={t('platformVoucherModal.searchPlaceholder')}
                className="rounded-overlay border-border text-label focus:border-primary h-10 w-full border bg-white pl-9 pr-3 font-medium uppercase placeholder:font-normal placeholder:normal-case focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!inputCode.trim() || applyVoucherMutation.isPending}
              className="rounded-overlay bg-primary text-label hover:bg-primary-hover h-10 px-4 font-bold text-white transition-all disabled:cursor-not-allowed disabled:opacity-50"
            >
              {applyVoucherMutation.isPending
                ? t('platformVoucherModal.checking')
                : t('platformVoucherModal.apply')}
            </button>
          </form>
        </div>

        {/* Voucher List Content */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {isLoading ? (
            <div className="text-label text-muted-foreground py-12 text-center">
              {t('platformVoucherModal.loading')}
            </div>
          ) : shippingVouchers.length === 0 && orderVouchers.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-body text-muted-foreground font-semibold">
                {t('platformVoucherModal.emptyTitle')}
              </p>
              <p className="text-label text-muted-foreground mt-1">
                {t('platformVoucherModal.emptySubtitle')}
              </p>
            </div>
          ) : (
            <>
              {/* SECTION 1: VOUCHER MIỄN PHÍ VẬN CHUYỂN */}
              {shippingVouchers.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Truck className="text-primary size-4" />
                    <h3 className="text-label text-primary font-bold uppercase tracking-wider">
                      {t('platformVoucherModal.shippingSection')}
                    </h3>
                  </div>

                  <div className="space-y-2.5">
                    {shippingVouchers.map((voucher) => (
                      <VoucherCardItem
                        key={voucher.id}
                        voucher={voucher}
                        rawSubtotal={rawMerchandiseSubtotal}
                        isApplied={currentAppliedCode === voucher.code}
                        isBestChoice={voucher.id === bestChoiceShippingId}
                        onApply={() => {
                          handleApplyCode(voucher.code);
                        }}
                        onRemove={handleRemoveVoucher}
                        isPending={applyVoucherMutation.isPending}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* SECTION 2: VOUCHER GIẢM GIÁ ĐƠN HÀNG */}
              {orderVouchers.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Tag className="text-terracotta size-4" />
                    <h3 className="text-label text-terracotta font-bold uppercase tracking-wider">
                      {t('platformVoucherModal.orderSection')}
                    </h3>
                  </div>

                  <div className="space-y-2.5">
                    {orderVouchers.map((voucher) => (
                      <VoucherCardItem
                        key={voucher.id}
                        voucher={voucher}
                        rawSubtotal={rawMerchandiseSubtotal}
                        isApplied={currentAppliedCode === voucher.code}
                        isBestChoice={voucher.id === bestChoiceOrderId}
                        onApply={() => {
                          handleApplyCode(voucher.code);
                        }}
                        onRemove={handleRemoveVoucher}
                        isPending={applyVoucherMutation.isPending}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="border-border bg-background flex items-center justify-between border-t px-6 py-3.5">
          <p className="text-caption text-muted-foreground">
            {currentAppliedCode ? (
              <span>
                {t('platformVoucherModal.appliedInfo')}
                <strong className="text-primary">{currentAppliedCode}</strong>
              </span>
            ) : (
              t('platformVoucherModal.defaultInfo')
            )}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-overlay border-border text-label text-muted-foreground hover:bg-background border bg-white px-4 py-2 font-semibold"
          >
            {t('platformVoucherModal.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface VoucherCardItemProps {
  voucher: PlatformVoucherItem;
  rawSubtotal: number;
  isApplied: boolean;
  isBestChoice?: boolean;
  onApply: () => void;
  onRemove: () => void;
  isPending: boolean;
}

function VoucherCardItem({
  voucher,
  rawSubtotal,
  isApplied,
  isBestChoice = false,
  onApply,
  onRemove,
  isPending,
}: VoucherCardItemProps) {
  const { t } = useTranslation('cart');
  const isShipping = voucher.voucherScope === 'SHIPPING_DISCOUNT';
  const isEligible = rawSubtotal >= voucher.minOrderValueMinor;
  const missingAmount = voucher.minOrderValueMinor - rawSubtotal;

  const discountText = useMemo(() => {
    if (voucher.discountType === 'PERCENTAGE') {
      const capText = voucher.maxDiscountMinor
        ? t('platformVoucherModal.maxCap', { cap: formatVnd(voucher.maxDiscountMinor) })
        : '';
      return `${t('platformVoucherModal.discountPercent', {
        percent: String(voucher.discountValue),
      })}${capText}`;
    }
    return t('platformVoucherModal.discountAmount', {
      amount: formatVnd(voucher.discountValue),
    });
  }, [voucher, t]);

  return (
    <div
      className={cn(
        'rounded-overlay group relative flex items-stretch overflow-hidden border transition-all',
        isApplied
          ? 'border-primary bg-primary-subtle/30 ring-primary ring-1'
          : isEligible
            ? isBestChoice
              ? 'border-primary-light bg-primary-subtle/20 hover:border-primary shadow-xs'
              : 'border-border hover:border-border-strong bg-white'
            : 'border-border bg-background/60 opacity-80',
      )}
    >
      {/* Left Coupon Badge Strip */}
      <div
        className={cn(
          'flex w-24 shrink-0 flex-col items-center justify-center border-r border-dashed p-2.5 text-center',
          isShipping
            ? 'border-primary-light bg-primary-subtle/70 text-primary'
            : 'border-terracotta/30 bg-terracotta-light/70 text-terracotta',
        )}
      >
        {isShipping ? (
          <Truck className="text-primary size-6 stroke-[1.8]" />
        ) : (
          <Percent className="text-terracotta size-6 stroke-[1.8]" />
        )}
        <span className="text-caption mt-1 font-black uppercase tracking-wider">
          {isShipping
            ? t('platformVoucherModal.freeshipBadge')
            : t('platformVoucherModal.orderBadge')}
        </span>
      </div>

      {/* Center Details */}
      <div className="flex min-w-0 flex-1 flex-col justify-between p-3">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-label text-foreground font-extrabold">{discountText}</span>
            <span className="rounded-inner bg-muted text-caption text-muted-foreground px-1.5 py-0.5 font-mono font-bold">
              {voucher.code}
            </span>
            {isBestChoice && (
              <span
                data-testid={`platform-voucher-best-choice-badge-${voucher.code}`}
                className="text-caption rounded-control border-primary-light bg-primary-subtle text-primary inline-flex items-center gap-1 border px-2 py-0.5 font-bold"
              >
                <ThumbsUp className="size-3 shrink-0 stroke-[2.5]" />
                <span>{t('platformVoucherModal.bestChoice')}</span>
              </span>
            )}
          </div>

          <p className="text-label text-muted-foreground mt-1 line-clamp-1">{voucher.title}</p>

          <div className="text-caption text-muted-foreground mt-1.5 flex flex-wrap items-center gap-2">
            <span>
              {t('platformVoucherModal.minOrder', {
                amount: formatVnd(voucher.minOrderValueMinor),
              })}
            </span>
            <span>•</span>
            <span>
              {t('platformVoucherModal.expiry', {
                date: new Date(voucher.expiresAt).toLocaleDateString('vi-VN'),
              })}
            </span>
          </div>
        </div>

        {/* Eligibility message */}
        {!isEligible && (
          <div className="text-caption text-warning mt-2 flex items-center gap-1 font-medium">
            <Info className="size-3" />
            <span>
              {t('platformVoucherModal.missingCondition', {
                missing: formatVnd(missingAmount),
              })}
            </span>
          </div>
        )}
      </div>

      {/* Right Action Button */}
      <div className="flex shrink-0 items-center justify-center p-3">
        {isApplied ? (
          <div className="flex flex-col items-center gap-1">
            <span className="text-caption rounded-pill bg-primary-light text-primary inline-flex items-center gap-1 px-2.5 py-1 font-bold">
              <Check className="size-3 stroke-[3]" />
              <span>{t('platformVoucherModal.using')}</span>
            </span>
            <button
              type="button"
              onClick={onRemove}
              disabled={isPending}
              className="text-caption text-destructive cursor-pointer hover:underline"
            >
              {t('platformVoucherModal.unselect')}
            </button>
          </div>
        ) : isEligible ? (
          <button
            type="button"
            onClick={onApply}
            disabled={isPending}
            className="shadow-xs rounded-surface bg-primary text-label hover:bg-primary-hover px-3.5 py-1.5 font-bold text-white transition-all active:scale-[0.98] disabled:opacity-50"
          >
            {t('platformVoucherModal.apply')}
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="rounded-surface border-border bg-muted text-label text-muted-foreground cursor-not-allowed border px-3 py-1.5 font-medium"
          >
            {t('platformVoucherModal.notEligible')}
          </button>
        )}
      </div>
    </div>
  );
}
