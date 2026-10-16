import { Check } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { VendorVoucherItem } from '@/features/vendors/types';
import { useToast } from '@/shared/ui/use-toast';

export interface VoucherCardProps {
  voucher: VendorVoucherItem;
}

export function VoucherCard({ voucher }: VoucherCardProps) {
  const { t } = useTranslation('vendor');
  const { showToast } = useToast();
  const [isSaved, setIsSaved] = useState(false);

  const normalizedMinOrder =
    voucher.minOrderValueMinor >= 100_000_000
      ? Math.round(voucher.minOrderValueMinor / 1000)
      : voucher.minOrderValueMinor;

  const formattedMinOrder =
    normalizedMinOrder > 0 ? `${(normalizedMinOrder / 1000).toLocaleString('vi-VN')}k` : '0đ';

  const expiryDate = new Date(voucher.expiresAt).toLocaleDateString('vi-VN');

  const discountDisplay =
    voucher.discountType === 'PERCENTAGE'
      ? `Giảm ${String(voucher.discountValue)}%`
      : `Giảm ${(voucher.discountValue / 1000).toLocaleString('vi-VN')}k`;

  const handleSave = () => {
    setIsSaved((prev) => {
      const next = !prev;
      showToast({
        type: 'success',
        message: next
          ? t('vouchers.saveSuccess', { code: voucher.code })
          : t('vouchers.unsaveSuccess', { code: voucher.code }),
      });
      return next;
    });
  };

  return (
    <div className="shadow-2xs rounded-control relative flex shrink-0 items-center overflow-hidden border border-gray-200 bg-white">
      {/* Left voucher details */}
      <div className="flex min-w-[155px] flex-col justify-center py-3 pl-4 pr-3">
        <div className="flex items-center gap-1.5">
          <span className="text-body sm:text-heading font-bold text-[#15803D]">
            {discountDisplay}
          </span>
          <span className="text-3xs rounded-xs bg-gray-100 px-1 py-0.5 font-semibold text-gray-500">
            {voucher.code}
          </span>
        </div>
        <div className="text-label mt-0.5 text-gray-500">
          {t('vouchers.minOrder')}: {formattedMinOrder}
        </div>
        <div className="mt-0.5 text-[11px] text-gray-400">HSD: {expiryDate}</div>
      </div>

      {/* Vertical solid green line separator with notch cutouts */}
      <div className="relative flex h-14 flex-col items-center justify-between">
        <div className="rounded-pill -mt-1.5 size-2 border-b border-gray-200 bg-[#F9FAFB]" />
        <div className="h-9 w-[2px] bg-[#15803D]" />
        <div className="rounded-pill -mb-1.5 size-2 border-t border-gray-200 bg-[#F9FAFB]" />
      </div>

      {/* Right button action */}
      <div className="flex items-center justify-center px-4 py-3">
        <button
          type="button"
          onClick={handleSave}
          className={`rounded-control text-label flex items-center gap-1 px-3.5 py-1.5 font-semibold transition-colors ${
            isSaved
              ? 'border border-[#15803D] bg-[#E8F5E9] text-[#15803D]'
              : 'shadow-2xs bg-[#1E4D2B] text-white hover:bg-[#163820]'
          }`}
        >
          {isSaved ? (
            <>
              <Check className="size-3 stroke-[2.5]" />
              <span>{t('vouchers.saved')}</span>
            </>
          ) : (
            <span>{t('vouchers.save')}</span>
          )}
        </button>
      </div>
    </div>
  );
}
