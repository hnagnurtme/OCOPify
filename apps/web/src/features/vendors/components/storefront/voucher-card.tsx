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
    <div className="shadow-2xs rounded-control border-border relative flex shrink-0 items-center overflow-hidden border bg-white">
      {/* Left voucher details */}
      <div className="flex min-w-[155px] flex-col justify-center py-3 pl-4 pr-3">
        <div className="flex items-center gap-1.5">
          <span className="text-body sm:text-heading text-primary font-bold">
            {discountDisplay}
          </span>
          <span className="text-3xs rounded-xs bg-muted text-muted-foreground px-1 py-0.5 font-semibold">
            {voucher.code}
          </span>
        </div>
        <div className="text-label text-muted-foreground mt-0.5">
          {t('vouchers.minOrder')}: {formattedMinOrder}
        </div>
        <div className="text-muted-foreground mt-0.5 text-[11px]">HSD: {expiryDate}</div>
      </div>

      {/* Vertical solid green line separator with notch cutouts */}
      <div className="relative flex h-14 flex-col items-center justify-between">
        <div className="rounded-pill border-border bg-background -mt-1.5 size-2 border-b" />
        <div className="bg-primary h-9 w-[2px]" />
        <div className="rounded-pill border-border bg-background -mb-1.5 size-2 border-t" />
      </div>

      {/* Right button action */}
      <div className="flex items-center justify-center px-4 py-3">
        <button
          type="button"
          onClick={handleSave}
          className={`rounded-control text-label flex items-center gap-1 px-3.5 py-1.5 font-semibold transition-colors ${
            isSaved
              ? 'border-primary bg-primary-50 text-primary border'
              : 'shadow-2xs bg-primary-900 hover:bg-primary-950 text-white'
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
