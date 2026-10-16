import { Check, Info, Search, Store, Tag, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useApplyVendorVoucher, useVendorVouchers } from '@/features/cart/api';
import type { VendorVoucherItem } from '@/features/cart/types';
import { formatVnd } from '@/features/home';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

export interface VendorVoucherModalProps {
  isOpen: boolean;
  onClose: () => void;
  vendorId: string;
  vendorName: string;
  currentAppliedCode?: string | null | undefined;
  rawSubtotalMinor: number;
}

export function VendorVoucherModal({
  isOpen,
  onClose,
  vendorId,
  vendorName,
  currentAppliedCode,
  rawSubtotalMinor,
}: VendorVoucherModalProps) {
  const { t } = useTranslation('cart');
  const { showToast } = useToast();
  const { data: vouchers = [], isLoading } = useVendorVouchers(vendorId);
  const applyVoucherMutation = useApplyVendorVoucher();

  const [inputCode, setInputCode] = useState('');

  const filteredVouchers = useMemo(() => {
    if (!inputCode.trim()) return vouchers;
    const q = inputCode.trim().toLowerCase();
    return vouchers.filter(
      (v) =>
        v.code.toLowerCase().includes(q) ||
        v.title.toLowerCase().includes(q) ||
        Boolean(v.description?.toLowerCase().includes(q)),
    );
  }, [vouchers, inputCode]);

  const handleApplyCode = (code: string) => {
    const trimmed = code.trim();
    if (!trimmed || applyVoucherMutation.isPending) return;

    applyVoucherMutation.mutate(
      {
        vendorId,
        code: trimmed,
      },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: t('vendorVoucherModal.appliedSuccess', {
              code: trimmed.toUpperCase(),
              vendorName,
            }),
          });
          setInputCode('');
          onClose();
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || t('vendorVoucherModal.applyError'),
          });
        },
      },
    );
  };

  const handleRemoveVoucher = () => {
    if (applyVoucherMutation.isPending) return;
    applyVoucherMutation.mutate(
      {
        vendorId,
        code: null,
      },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: t('vendorVoucherModal.removedSuccess', { vendorName }),
          });
        },
      },
    );
  };

  const handleSearchSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    handleApplyCode(inputCode);
  };

  if (!isOpen) return null;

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
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#A43700]">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">{t('vendorVoucherModal.title')}</h2>
              <p className="line-clamp-1 text-xs text-gray-500">{vendorName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
            }}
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
                placeholder={t('vendorVoucherModal.searchPlaceholder')}
                className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 text-xs font-medium uppercase placeholder:font-normal placeholder:normal-case focus:border-[#A43700] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!inputCode.trim() || applyVoucherMutation.isPending}
              className="h-10 rounded-xl bg-[#A43700] px-4 text-xs font-bold text-white transition-all hover:bg-[#832c00] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {applyVoucherMutation.isPending
                ? t('vendorVoucherModal.checking')
                : t('vendorVoucherModal.apply')}
            </button>
          </form>
        </div>

        {/* Voucher List Content */}
        <div className="flex-1 space-y-3 overflow-y-auto p-6">
          {isLoading ? (
            <div className="py-12 text-center text-xs text-gray-400">
              {t('vendorVoucherModal.loading')}
            </div>
          ) : filteredVouchers.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-semibold text-gray-700">
                {t('vendorVoucherModal.emptyTitle')}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                {inputCode.trim()
                  ? t('vendorVoucherModal.emptySubtitleSearch')
                  : t('vendorVoucherModal.emptySubtitleNoVouchers')}
              </p>
            </div>
          ) : (
            filteredVouchers.map((voucher) => (
              <VendorVoucherCardItem
                key={voucher.id}
                voucher={voucher}
                rawSubtotal={rawSubtotalMinor}
                isApplied={currentAppliedCode === voucher.code}
                onApply={() => {
                  handleApplyCode(voucher.code);
                }}
                onRemove={handleRemoveVoucher}
                isPending={applyVoucherMutation.isPending}
              />
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50 px-6 py-3.5">
          <p className="text-2xs text-gray-500">
            {currentAppliedCode ? (
              <span>
                {t('vendorVoucherModal.appliedInfo')}
                <strong className="text-amber-800">{currentAppliedCode}</strong>
              </span>
            ) : (
              t('vendorVoucherModal.defaultInfo')
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
            }}
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            {t('vendorVoucherModal.close')}
          </button>
        </div>
      </div>
    </div>
  );
}

interface VendorVoucherCardItemProps {
  voucher: VendorVoucherItem;
  rawSubtotal: number;
  isApplied: boolean;
  onApply: () => void;
  onRemove: () => void;
  isPending: boolean;
}

function VendorVoucherCardItem({
  voucher,
  rawSubtotal,
  isApplied,
  onApply,
  onRemove,
  isPending,
}: VendorVoucherCardItemProps) {
  const { t } = useTranslation('cart');
  const isEligible = rawSubtotal >= voucher.minOrderValueMinor;
  const missingAmount = voucher.minOrderValueMinor - rawSubtotal;

  const discountText = useMemo(() => {
    if (voucher.discountType === 'PERCENTAGE') {
      const capText = voucher.maxDiscountMinor
        ? t('vendorVoucherModal.maxCap', { cap: formatVnd(voucher.maxDiscountMinor) })
        : '';
      return `${t('vendorVoucherModal.discountPercent', {
        percent: String(voucher.discountValue),
      })}${capText}`;
    }
    return t('vendorVoucherModal.discountAmount', {
      amount: formatVnd(voucher.discountValue),
    });
  }, [voucher, t]);

  return (
    <div
      className={cn(
        'group relative flex items-stretch overflow-hidden rounded-xl border transition-all',
        isApplied
          ? 'border-[#A43700] bg-amber-50/40 ring-1 ring-[#A43700]'
          : isEligible
            ? 'border-gray-200 bg-white hover:border-gray-300'
            : 'border-gray-200 bg-gray-50/60 opacity-80',
      )}
    >
      {/* Left Coupon Badge Strip */}
      <div className="flex w-24 shrink-0 flex-col items-center justify-center border-r border-dashed border-amber-200 bg-amber-50/70 p-2.5 text-center text-amber-900">
        <Tag className="h-6 w-6 stroke-[1.8] text-[#A43700]" />
        <span className="mt-1 text-[10px] font-black uppercase tracking-wider text-[#A43700]">
          {t('vendorVoucherModal.badge')}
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
              {t('vendorVoucherModal.minOrder', {
                amount: formatVnd(voucher.minOrderValueMinor),
              })}
            </span>
            <span>•</span>
            <span>
              {t('vendorVoucherModal.expiry', {
                date: new Date(voucher.expiresAt).toLocaleDateString('vi-VN'),
              })}
            </span>
          </div>
        </div>

        {/* Eligibility message */}
        {!isEligible && (
          <div className="text-2xs mt-2 flex items-center gap-1 font-medium text-amber-700">
            <Info className="h-3 w-3 shrink-0" />
            <span>
              {t('vendorVoucherModal.missingCondition', {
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
              <span>{t('vendorVoucherModal.using')}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                onRemove();
              }}
              disabled={isPending}
              className="cursor-pointer text-[11px] text-red-600 hover:underline"
            >
              {t('vendorVoucherModal.unselect')}
            </button>
          </div>
        ) : isEligible ? (
          <button
            type="button"
            onClick={() => {
              onApply();
            }}
            disabled={isPending}
            className="shadow-xs rounded-lg bg-[#A43700] px-3.5 py-1.5 text-xs font-bold text-white transition-all hover:bg-[#832c00] active:scale-[0.98] disabled:opacity-50"
          >
            {t('vendorVoucherModal.apply')}
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="cursor-not-allowed rounded-lg border border-gray-200 bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-400"
          >
            {t('vendorVoucherModal.notEligible')}
          </button>
        )}
      </div>
    </div>
  );
}
