import { ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useCart } from '@/features/cart/api';
import {
  CartSkeleton,
  DeliveryOrderSummaryCard,
  DeliveryRecipientCard,
  PAYMENT_METHOD_OPTIONS,
  PaymentMethodsCard,
  type PaymentMethodId,
} from '@/features/cart/components';
import { StorefrontFooter, StorefrontHeader } from '@/features/home';
import { useToast } from '@/shared/ui';

export function DeliveryPage() {
  const { t } = useTranslation('cart');
  const { showToast } = useToast();
  const { data: cart, isLoading, isError, error, refetch } = useCart();

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>('VIETQR');
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);

  const handleConfirmPayment = () => {
    if (!cart || cart.selectedItemCount === 0 || !cart.summary.canCheckout) {
      showToast({
        type: 'error',
        message: t('summary.mustSelectItems'),
      });
      return;
    }

    if (!cart.deliveryAddress) {
      showToast({
        type: 'error',
        message: t('delivery.orderSummary.missingAddressError'),
      });
      setIsAddressModalOpen(true);
      return;
    }

    const selectedOption =
      PAYMENT_METHOD_OPTIONS.find((opt) => opt.id === selectedMethod) ?? PAYMENT_METHOD_OPTIONS[0];

    showToast({
      type: 'success',
      message: t('delivery.orderSummary.confirmSuccess', {
        method: selectedOption ? t(selectedOption.titleKey) : selectedMethod,
      }),
    });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F9F8]">
      {/* 1. Global Storefront Header */}
      <StorefrontHeader />

      {/* 2. Main Delivery & Payment Content */}
      <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {isLoading ? (
          <CartSkeleton />
        ) : isError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
            <p className="text-sm font-bold text-red-800">
              {t('page.loadError', {
                message: error.message || t('page.defaultErrorMessage'),
              })}
            </p>
            <button
              type="button"
              onClick={() => {
                void refetch();
              }}
              className="mt-4 rounded-xl bg-[#1E6915] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#165010]"
            >
              {t('page.retry')}
            </button>
          </div>
        ) : !cart || cart.selectedItemCount === 0 ? (
          <div className="shadow-xs mx-auto max-w-lg rounded-2xl border border-gray-100 bg-white p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-[#1E6915]">
              <ShoppingBag className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-lg font-bold text-[#151E19]">
              {t('delivery.noSelectedItems.title')}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#66736B]">
              {t('delivery.noSelectedItems.description')}
            </p>
            <Link
              to="/cart"
              className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-[#1E6915] px-6 text-xs font-bold text-white transition-colors hover:bg-[#165010]"
            >
              {t('delivery.noSelectedItems.backToCart')}
            </Link>
          </div>
        ) : (
          /* 2-Column Layout matching Figma 11:683 */
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Left Column: Payment Methods (8 cols on desktop) */}
            <div className="lg:col-span-8">
              <PaymentMethodsCard
                selectedMethod={selectedMethod}
                onSelectMethod={setSelectedMethod}
              />
            </div>

            {/* Right Column: Order Summary + Delivery Address (4 cols on desktop) */}
            <div className="space-y-4 lg:col-span-4">
              <DeliveryOrderSummaryCard
                vendorGroups={cart.vendorGroups}
                summary={cart.summary}
                selectedItemCount={cart.selectedItemCount}
                onConfirmPayment={handleConfirmPayment}
              />

              <DeliveryRecipientCard
                deliveryAddress={cart.deliveryAddress}
                isModalOpen={isAddressModalOpen}
                onOpenModal={() => {
                  setIsAddressModalOpen(true);
                }}
                onCloseModal={() => {
                  setIsAddressModalOpen(false);
                }}
              />
            </div>
          </div>
        )}
      </main>

      {/* 3. Global Storefront Footer */}
      <StorefrontFooter />
    </div>
  );
}
