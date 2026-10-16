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
      className="shadow-xs rounded-overlay border-border border bg-white p-6"
    >
      <h2 id="payment-methods-heading" className="text-heading text-foreground font-bold">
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
              className={`rounded-surface bg-background flex min-h-16 w-full cursor-pointer items-center gap-3.5 border px-4 py-3 text-left transition-all ${
                isSelected
                  ? 'border-primary ring-primary/10 ring-1'
                  : 'border-border hover:border-primary/50'
              }`}
            >
              <span
                className={`rounded-pill flex size-5 shrink-0 items-center justify-center border transition-colors ${
                  isSelected ? 'border-primary' : 'border-muted-foreground'
                }`}
              >
                {isSelected && <span className="rounded-pill bg-primary size-2.5" />}
              </span>

              <div className="min-w-0 flex-1">
                <div className="text-body text-foreground font-semibold">{t(option.titleKey)}</div>
                <div className="text-label text-muted-foreground mt-0.5">
                  {t(option.descriptionKey)}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
