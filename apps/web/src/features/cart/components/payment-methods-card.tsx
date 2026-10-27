import { AlertCircle } from 'lucide-react';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import {
  CodIcon,
  InternationalCardIcon,
  NapasIcon,
  VietQrIcon,
  VnpayIcon,
  ZaloPayIcon,
} from '@/features/checkout';

export type PaymentMethodId =
  'VIETQR' | 'ZALOPAY' | 'VNPAY' | 'COD' | 'NAPAS_ATM' | 'INTERNATIONAL_CARD';

interface PaymentMethodOption {
  id: PaymentMethodId;
  titleKey:
    | 'delivery.paymentMethods.vietqr.title'
    | 'delivery.paymentMethods.cod.title'
    | 'delivery.paymentMethods.momo.title'
    | 'delivery.paymentMethods.zalopay.title'
    | 'delivery.paymentMethods.vnpay.title'
    | 'delivery.paymentMethods.napasAtm.title'
    | 'delivery.paymentMethods.internationalCard.title';
  descriptionKey:
    | 'delivery.paymentMethods.vietqr.description'
    | 'delivery.paymentMethods.cod.description'
    | 'delivery.paymentMethods.momo.description'
    | 'delivery.paymentMethods.zalopay.description'
    | 'delivery.paymentMethods.vnpay.description'
    | 'delivery.paymentMethods.napasAtm.description'
    | 'delivery.paymentMethods.internationalCard.description';
  icon: (props: { className?: string }) => ReactNode;
}

export const PAYMENT_METHOD_OPTIONS: readonly PaymentMethodOption[] = [
  {
    id: 'VIETQR',
    titleKey: 'delivery.paymentMethods.vietqr.title',
    descriptionKey: 'delivery.paymentMethods.vietqr.description',
    icon: VietQrIcon,
  },
  {
    id: 'COD',
    titleKey: 'delivery.paymentMethods.cod.title',
    descriptionKey: 'delivery.paymentMethods.cod.description',
    icon: CodIcon,
  },
  {
    id: 'VNPAY',
    titleKey: 'delivery.paymentMethods.vnpay.title',
    descriptionKey: 'delivery.paymentMethods.vnpay.description',
    icon: VnpayIcon,
  },
  {
    id: 'ZALOPAY',
    titleKey: 'delivery.paymentMethods.zalopay.title',
    descriptionKey: 'delivery.paymentMethods.zalopay.description',
    icon: ZaloPayIcon,
  },
  {
    id: 'NAPAS_ATM',
    titleKey: 'delivery.paymentMethods.napasAtm.title',
    descriptionKey: 'delivery.paymentMethods.napasAtm.description',
    icon: NapasIcon,
  },
  {
    id: 'INTERNATIONAL_CARD',
    titleKey: 'delivery.paymentMethods.internationalCard.title',
    descriptionKey: 'delivery.paymentMethods.internationalCard.description',
    icon: InternationalCardIcon,
  },
];

interface PaymentMethodsCardProps {
  selectedMethod: PaymentMethodId;
  onSelectMethod: (method: PaymentMethodId) => void;
  isCodEligible?: boolean | undefined;
  codIneligibilityReason?: string | null | undefined;
}

export function PaymentMethodsCard({
  selectedMethod,
  onSelectMethod,
  isCodEligible = true,
  codIneligibilityReason,
}: PaymentMethodsCardProps) {
  const { t } = useTranslation('cart');

  return (
    <section
      aria-labelledby="payment-methods-heading"
      className="shadow-xs space-y-4 rounded-2xl border border-gray-200 bg-white p-6"
    >
      <div className="flex items-center justify-between border-b border-gray-100 pb-3">
        <h2 id="payment-methods-heading" className="text-base font-bold text-gray-900">
          {t('delivery.paymentMethods.title')}
        </h2>
        <span className="text-xs font-medium text-gray-500">Chọn phương thức thanh toán</span>
      </div>

      <div role="radiogroup" aria-labelledby="payment-methods-heading" className="space-y-3">
        {PAYMENT_METHOD_OPTIONS.map((option) => {
          const isSelected = selectedMethod === option.id;
          const isDisabled = option.id === 'COD' && !isCodEligible;
          const IconComponent = option.icon;

          return (
            <div key={option.id} className="space-y-1">
              <button
                type="button"
                role="radio"
                disabled={isDisabled}
                aria-checked={isSelected}
                aria-disabled={isDisabled}
                onClick={() => {
                  if (!isDisabled) {
                    onSelectMethod(option.id);
                  }
                }}
                className={`flex min-h-16 w-full items-center gap-3.5 rounded-xl border p-3.5 text-left transition-all ${
                  isDisabled
                    ? 'cursor-not-allowed border-dashed border-gray-200 bg-gray-50/80 opacity-60'
                    : isSelected
                      ? 'shadow-xs cursor-pointer border-[#1E4D2B] bg-[#F7FBF8] ring-1 ring-[#1E4D2B]/20'
                      : 'cursor-pointer border-gray-200 bg-white hover:border-[#1E4D2B]/40 hover:bg-gray-50/60'
                }`}
              >
                {/* Radio Indicator */}
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    isDisabled
                      ? 'border-gray-200 bg-gray-100'
                      : isSelected
                        ? 'border-[#1E4D2B] bg-[#1E4D2B]'
                        : 'border-gray-300 bg-white'
                  }`}
                >
                  {isSelected && !isDisabled && <span className="h-2 w-2 rounded-full bg-white" />}
                </span>

                {/* Payment Method Brand Icon */}
                <div className="flex shrink-0 items-center justify-center">
                  <IconComponent className="shadow-xs h-10 w-10 shrink-0 rounded-lg" />
                </div>

                {/* Text Info */}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-gray-900">{t(option.titleKey)}</span>
                    {/* {option.id === 'COD' && (
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                        Tiền mặt
                      </span>
                    )} */}
                  </div>
                  <div className="mt-0.5 text-xs text-gray-500">{t(option.descriptionKey)}</div>
                </div>
              </button>

              {/* COD Ineligibility Warning */}
              {option.id === 'COD' && isDisabled && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-2.5 text-xs text-amber-800">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>
                    {codIneligibilityReason ??
                      'Đơn hàng có nông sản tươi sống giao xa liên vùng không hỗ trợ thanh toán khi nhận hàng. Vui lòng thanh toán trực tuyến.'}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
