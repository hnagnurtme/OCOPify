import { Check, Info, Percent, Search, Tag, Ticket, Truck, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useApplyPlatformVoucher, usePlatformVouchers } from '@/features/cart/api';
import type { PlatformVoucherItem } from '@/features/cart/types';
import { formatVnd } from '@/features/home';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

export interface PlatformVoucherModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentAppliedCode?: string | null | undefined;
  rawMerchandiseSubtotal: number;
}

export function PlatformVoucherModal({
  isOpen,
  onClose,
  currentAppliedCode,
  rawMerchandiseSubtotal,
}: PlatformVoucherModalProps) {
  const { t } = useTranslation('cart');
  const { showToast } = useToast();
  const { data: vouchers = [], isLoading } = usePlatformVouchers();
  const applyVoucherMutation = useApplyPlatformVoucher();

  const [inputCode, setInputCode] = useState('');

  if (!isOpen) return null;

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

  const filterVouchers = (list: PlatformVoucherItem[]) => {
    if (!inputCode.trim()) return list;
    const q = inputCode.trim().toLowerCase();
    return list.filter(
      (v) =>
        v.code.toLowerCase().includes(q) ||
        v.title.toLowerCase().includes(q) ||
        Boolean(v.description?.toLowerCase().includes(q)),
    );
  };

  const shippingVouchers = filterVouchers(
    vouchers.filter((v) => v.voucherScope === 'SHIPPING_DISCOUNT'),
  );
  const orderVouchers = filterVouchers(vouchers.filter((v) => v.voucherScope === 'ORDER_DISCOUNT'));

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="backdrop-blur-xs fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#1E6915]">
              <Ticket className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">
                {t('platformVoucherModal.title')}
              </h2>
              <p className="text-xs text-gray-500">{t('platformVoucherModal.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Direct Apply Bar */}
        <div className="border-b border-gray-100 bg-gray-50/70 p-4">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={inputCode}
                onChange={(e) => {
                  setInputCode(e.target.value.toUpperCase());
                }}
                placeholder={t('platformVoucherModal.searchPlaceholder')}
                className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-xs font-medium uppercase placeholder:font-normal placeholder:normal-case focus:border-[#1E6915] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!inputCode.trim() || applyVoucherMutation.isPending}
              className="h-10 rounded-xl bg-[#1E6915] px-4 text-xs font-bold text-white transition-all hover:bg-[#165010] disabled:cursor-not-allowed disabled:opacity-50"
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
            <div className="py-12 text-center text-xs text-gray-400">
              {t('platformVoucherModal.loading')}
            </div>
          ) : shippingVouchers.length === 0 && orderVouchers.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-semibold text-gray-700">
                {t('platformVoucherModal.emptyTitle')}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                {t('platformVoucherModal.emptySubtitle')}
              </p>
            </div>
          ) : (
            <>
              {/* SECTION 1: VOUCHER MIỄN PHÍ VẬN CHUYỂN */}
              {shippingVouchers.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-[#1E6915]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E6915]">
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
                    <Tag className="h-4 w-4 text-[#A43700]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#A43700]">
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
        <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50 px-6 py-3.5">
          <p className="text-2xs text-gray-500">
            {currentAppliedCode ? (
              <span>
                {t('platformVoucherModal.appliedInfo')}
                <strong className="text-emerald-700">{currentAppliedCode}</strong>
              </span>
            ) : (
              t('platformVoucherModal.defaultInfo')
            )}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            {t('platformVoucherModal.close')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface VoucherCardItemProps {
  voucher: PlatformVoucherItem;
  rawSubtotal: number;
  isApplied: boolean;
  onApply: () => void;
  onRemove: () => void;
  isPending: boolean;
}

function VoucherCardItem({
  voucher,
  rawSubtotal,
  isApplied,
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
        'group relative flex items-stretch overflow-hidden rounded-xl border transition-all',
        isApplied
          ? 'border-[#1E6915] bg-emerald-50/30 ring-1 ring-[#1E6915]'
          : isEligible
            ? 'border-gray-200 bg-white hover:border-gray-300'
            : 'border-gray-200 bg-gray-50/60 opacity-80',
      )}
    >
      {/* Left Coupon Badge Strip */}
      <div
        className={cn(
          'flex w-24 shrink-0 flex-col items-center justify-center border-r border-dashed p-2.5 text-center',
          isShipping
            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
            : 'border-amber-200 bg-amber-50/70 text-amber-900',
        )}
      >
        {isShipping ? (
          <Truck className="h-6 w-6 stroke-[1.8] text-[#1E6915]" />
        ) : (
          <Percent className="h-6 w-6 stroke-[1.8] text-[#A43700]" />
        )}
        <span className="mt-1 text-[10px] font-black uppercase tracking-wider">
          {isShipping
            ? t('platformVoucherModal.freeshipBadge')
            : t('platformVoucherModal.orderBadge')}
        </span>
      </div>

      {/* Center Details */}
      <div className="flex min-w-0 flex-1 flex-col justify-between p-3">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-extrabold text-gray-900">{discountText}</span>
            <span className="rounded-sm bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-gray-700">
              {voucher.code}
            </span>
          </div>

          <p className="mt-1 line-clamp-1 text-xs text-gray-600">{voucher.title}</p>

          <div className="text-2xs mt-1.5 flex flex-wrap items-center gap-2 text-gray-500">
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
          <div className="text-2xs mt-2 flex items-center gap-1 font-medium text-amber-700">
            <Info className="h-3 w-3" />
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
            <span className="text-2xs inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800">
              <Check className="h-3 w-3 stroke-[3]" />
              <span>{t('platformVoucherModal.using')}</span>
            </span>
            <button
              type="button"
              onClick={onRemove}
              disabled={isPending}
              className="cursor-pointer text-[11px] text-red-600 hover:underline"
            >
              {t('platformVoucherModal.unselect')}
            </button>
          </div>
        ) : isEligible ? (
          <button
            type="button"
            onClick={onApply}
            disabled={isPending}
            className="shadow-xs rounded-lg bg-[#1E6915] px-3.5 py-1.5 text-xs font-bold text-white transition-all hover:bg-[#165010] active:scale-[0.98] disabled:opacity-50"
          >
            {t('platformVoucherModal.apply')}
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="cursor-not-allowed rounded-lg border border-gray-200 bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-400"
          >
            {t('platformVoucherModal.notEligible')}
          </button>
        )}
      </div>
    </div>
  );
}
