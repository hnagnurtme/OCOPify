import { useTranslation } from 'react-i18next';

import type { CalculatedCartSummary, CalculatedVendorGroup } from '@/features/cart/types';
import { formatVnd } from '@/features/home';

interface DeliveryOrderSummaryCardProps {
  vendorGroups: CalculatedVendorGroup[];
  summary: CalculatedCartSummary;
  selectedItemCount: number;
  onConfirmPayment: () => void;
}

export function DeliveryOrderSummaryCard({
  vendorGroups,
  summary,
  selectedItemCount,
  onConfirmPayment,
}: DeliveryOrderSummaryCardProps) {
  const { t } = useTranslation('cart');

  const selectedVendorGroups = vendorGroups
    .map((group) => ({
      vendor: group.vendor,
      selectedCount: group.items.filter((item) => item.isSelected).length,
    }))
    .filter((entry) => entry.selectedCount > 0);

  const vendorCount = selectedVendorGroups.length;

  return (
    <section
      aria-labelledby="delivery-order-summary-heading"
      className="shadow-xs rounded-overlay border-border border bg-white p-5"
    >
      <h2 id="delivery-order-summary-heading" className="text-body text-foreground font-bold">
        {t('delivery.orderSummary.title')}
      </h2>

      {/* Danh sách HTX có sản phẩm được chọn */}
      <div className="mt-3.5 space-y-2">
        {selectedVendorGroups.map((entry) => (
          <div key={entry.vendor.id} className="flex items-center justify-between gap-3">
            <span className="text-label text-foreground truncate font-semibold">
              {entry.vendor.name}
            </span>
            <span className="text-label text-muted-foreground shrink-0">
              {t('delivery.orderSummary.vendorProductCount', { count: entry.selectedCount })}
            </span>
          </div>
        ))}
      </div>

      {/* Đường phân cách */}
      <div className="border-border my-3.5 border-t" />

      {/* Chi tiết tiền hàng, phí vận chuyển, giảm giá voucher */}
      <div className="text-body space-y-2.5">
        <div className="text-muted-foreground flex items-center justify-between">
          <span>
            {t('delivery.orderSummary.merchandiseLabel', {
              itemCount: selectedItemCount,
              vendorCount,
            })}
          </span>
          <span className="text-foreground font-semibold">
            {formatVnd(summary.rawMerchandiseSubtotalMinor)}
          </span>
        </div>

        <div className="text-muted-foreground flex items-center justify-between">
          <span>
            {t('delivery.orderSummary.shippingLabel', {
              vendorCount,
            })}
          </span>
          <span className="text-foreground font-semibold">
            {summary.totalShippingFeeMinor > 0 ? formatVnd(summary.totalShippingFeeMinor) : '0₫'}
          </span>
        </div>

        <div className="text-primary flex items-center justify-between">
          <span>{t('delivery.orderSummary.voucherDiscountLabel')}</span>
          <span className="font-bold">
            -{summary.totalDiscountMinor > 0 ? formatVnd(summary.totalDiscountMinor) : '0₫'}
          </span>
        </div>
      </div>

      {/* Đường phân cách */}
      <div className="border-border my-4 border-t" />

      {/* Tổng thanh toán */}
      <div className="mb-4 flex items-baseline justify-between">
        <span className="text-body text-foreground font-bold">
          {t('delivery.orderSummary.totalPayable')}
        </span>
        <span className="text-display text-primary font-bold leading-none">
          {formatVnd(summary.totalPayableMinor)}
        </span>
      </div>

      {/* Nút Xác nhận thanh toán */}
      <button
        type="button"
        onClick={onConfirmPayment}
        disabled={!summary.canCheckout || selectedItemCount === 0}
        className="rounded-surface bg-primary text-body hover:bg-primary-hover flex h-12 w-full cursor-pointer items-center justify-center font-bold text-white transition-all active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span>{t('delivery.orderSummary.confirmPayment')}</span>
      </button>
    </section>
  );
}
