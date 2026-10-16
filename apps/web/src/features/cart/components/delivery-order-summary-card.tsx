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
      className="shadow-xs rounded-xl border border-gray-100 bg-white p-5"
    >
      <h2 id="delivery-order-summary-heading" className="text-base font-bold text-[#151E19]">
        {t('delivery.orderSummary.title')}
      </h2>

      {/* Danh sách HTX có sản phẩm được chọn */}
      <div className="mt-3.5 space-y-2">
        {selectedVendorGroups.map((entry) => (
          <div key={entry.vendor.id} className="flex items-center justify-between gap-3">
            <span className="truncate text-[13px] font-semibold text-[#151E19]">
              {entry.vendor.name}
            </span>
            <span className="shrink-0 text-[13px] text-[#66736B]">
              {t('delivery.orderSummary.vendorProductCount', { count: entry.selectedCount })}
            </span>
          </div>
        ))}
      </div>

      {/* Đường phân cách */}
      <div className="my-3.5 border-t border-[#E6F0E8]" />

      {/* Chi tiết tiền hàng, phí vận chuyển, giảm giá voucher */}
      <div className="space-y-2.5 text-sm">
        <div className="flex items-center justify-between text-[#66736B]">
          <span>
            {t('delivery.orderSummary.merchandiseLabel', {
              itemCount: selectedItemCount,
              vendorCount,
            })}
          </span>
          <span className="font-semibold text-[#151E19]">
            {formatVnd(summary.rawMerchandiseSubtotalMinor)}
          </span>
        </div>

        <div className="flex items-center justify-between text-[#66736B]">
          <span>
            {t('delivery.orderSummary.shippingLabel', {
              vendorCount,
            })}
          </span>
          <span className="font-semibold text-[#151E19]">
            {summary.totalShippingFeeMinor > 0 ? formatVnd(summary.totalShippingFeeMinor) : '0₫'}
          </span>
        </div>

        <div className="flex items-center justify-between text-[#1E6915]">
          <span>{t('delivery.orderSummary.voucherDiscountLabel')}</span>
          <span className="font-bold">
            -{summary.totalDiscountMinor > 0 ? formatVnd(summary.totalDiscountMinor) : '0₫'}
          </span>
        </div>
      </div>

      {/* Đường phân cách */}
      <div className="my-4 border-t border-[#E6F0E8]" />

      {/* Tổng thanh toán */}
      <div className="mb-4 flex items-baseline justify-between">
        <span className="text-base font-bold text-[#151E19]">
          {t('delivery.orderSummary.totalPayable')}
        </span>
        <span className="text-[30px] font-bold leading-none text-[#1E6915]">
          {formatVnd(summary.totalPayableMinor)}
        </span>
      </div>

      {/* Nút Xác nhận thanh toán */}
      <button
        type="button"
        onClick={onConfirmPayment}
        disabled={!summary.canCheckout || selectedItemCount === 0}
        className="flex h-12 w-full cursor-pointer items-center justify-center rounded-lg bg-[#1E6915] text-[15px] font-bold text-white transition-all hover:bg-[#165010] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span>{t('delivery.orderSummary.confirmPayment')}</span>
      </button>
    </section>
  );
}
