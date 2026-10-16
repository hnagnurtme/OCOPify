import { useTranslation } from 'react-i18next';

import type { VendorVoucherItem } from '@/features/vendors/types';

import { VoucherCard } from './voucher-card';

export interface VendorVouchersCarouselProps {
  vouchers: VendorVoucherItem[] | { data?: VendorVoucherItem[] } | undefined;
  isLoading: boolean;
}

export function VendorVouchersCarousel({ vouchers, isLoading }: VendorVouchersCarouselProps) {
  const { t } = useTranslation('vendor');

  if (isLoading) {
    return (
      <div className="py-4">
        <div className="bg-muted/60 mb-3 h-6 w-36 animate-pulse rounded" />
        <div className="flex gap-4 overflow-x-auto pb-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-control h-20 w-60 shrink-0 animate-pulse bg-gray-100" />
          ))}
        </div>
      </div>
    );
  }

  // Defensive array extraction to guarantee vouchers is an iterable Array
  let voucherList: VendorVoucherItem[] = [];
  if (Array.isArray(vouchers)) {
    voucherList = vouchers;
  } else if (
    vouchers &&
    typeof vouchers === 'object' &&
    'data' in vouchers &&
    Array.isArray((vouchers as { data: unknown }).data)
  ) {
    voucherList = (vouchers as { data: VendorVoucherItem[] }).data;
  }

  if (voucherList.length === 0) {
    return null;
  }

  return (
    <div className="mb-4 py-2">
      <h2 className="text-heading mb-3 font-bold text-gray-900">{t('vouchers.title')}</h2>
      <div className="scrollbar-thin scrollbar-thumb-muted flex gap-4 overflow-x-auto pb-2">
        {voucherList.map((voucher) => (
          <VoucherCard key={voucher.id} voucher={voucher} />
        ))}
      </div>
    </div>
  );
}
