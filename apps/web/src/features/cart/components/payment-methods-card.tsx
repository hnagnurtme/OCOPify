import { useTranslation } from 'react-i18next';

export type PaymentMethodId =
  'VIETQR' | 'MOMO' | 'ZALOPAY' | 'VNPAY' | 'NAPAS_ATM' | 'INTERNATIONAL_CARD';

interface PaymentMethodOption {
  id: PaymentMethodId;
  titleKey:
    | 'delivery.paymentMethods.vietqr.title'
    | 'delivery.paymentMethods.momo.title'
    | 'delivery.paymentMethods.zalopay.title'
    | 'delivery.paymentMethods.vnpay.title'
    | 'delivery.paymentMethods.napasAtm.title'
    | 'delivery.paymentMethods.internationalCard.title';
  descriptionKey:
    | 'delivery.paymentMethods.vietqr.description'
    | 'delivery.paymentMethods.momo.description'
    | 'delivery.paymentMethods.zalopay.description'
    | 'delivery.paymentMethods.vnpay.description'
    | 'delivery.paymentMethods.napasAtm.description'
    | 'delivery.paymentMethods.internationalCard.description';
}

export const PAYMENT_METHOD_OPTIONS: readonly PaymentMethodOption[] = [
  {
    id: 'VIETQR',
    titleKey: 'delivery.paymentMethods.vietqr.title',
    descriptionKey: 'delivery.paymentMethods.vietqr.description',
  },
  {
    id: 'MOMO',
    titleKey: 'delivery.paymentMethods.momo.title',
    descriptionKey: 'delivery.paymentMethods.momo.description',
  },
  {
    id: 'ZALOPAY',
    titleKey: 'delivery.paymentMethods.zalopay.title',
    descriptionKey: 'delivery.paymentMethods.zalopay.description',
  },
  {
    id: 'VNPAY',
    titleKey: 'delivery.paymentMethods.vnpay.title',
    descriptionKey: 'delivery.paymentMethods.vnpay.description',
  },
  {
    id: 'NAPAS_ATM',
    titleKey: 'delivery.paymentMethods.napasAtm.title',
    descriptionKey: 'delivery.paymentMethods.napasAtm.description',
  },
  {
    id: 'INTERNATIONAL_CARD',
    titleKey: 'delivery.paymentMethods.internationalCard.title',
    descriptionKey: 'delivery.paymentMethods.internationalCard.description',
  },
];

interface PaymentMethodsCardProps {
  selectedMethod: PaymentMethodId;
  onSelectMethod: (method: PaymentMethodId) => void;
}

export function PaymentMethodsCard({ selectedMethod, onSelectMethod }: PaymentMethodsCardProps) {
  const { t } = useTranslation('cart');

  return (
    <section
      aria-labelledby="payment-methods-heading"
      className="shadow-xs rounded-xl border border-gray-100 bg-white p-6"
    >
      <h2 id="payment-methods-heading" className="text-lg font-bold text-[#151E19]">
        {t('delivery.paymentMethods.title')}
      </h2>

      <div role="radiogroup" aria-labelledby="payment-methods-heading" className="mt-5 space-y-3">
        {PAYMENT_METHOD_OPTIONS.map((option) => {
          const isSelected = selectedMethod === option.id;

          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => {
                onSelectMethod(option.id);
              }}
              className={`flex min-h-[66px] w-full cursor-pointer items-center gap-3.5 rounded-lg border bg-[#FAFBF9] px-4 py-3 text-left transition-all ${
                isSelected
                  ? 'border-[#1E6915] ring-1 ring-[#1E6915]/10'
                  : 'border-[#E3E9E5] hover:border-[#1E6915]/50'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                  isSelected ? 'border-[#1E6915]' : 'border-[#66736B]'
                }`}
              >
                {isSelected && <span className="h-2.5 w-2.5 rounded-full bg-[#1E6915]" />}
              </span>

              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#151E19]">{t(option.titleKey)}</div>
                <div className="mt-0.5 text-xs text-[#66736B]">{t(option.descriptionKey)}</div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
