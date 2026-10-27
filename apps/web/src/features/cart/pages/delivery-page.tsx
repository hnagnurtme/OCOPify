import { ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { useCart } from '@/features/cart/api';
import {
  CartSkeleton,
  DeliveryOrderSummaryCard,
  DeliveryRecipientCard,
  PaymentMethodsCard,
  type PaymentMethodId,
} from '@/features/cart/components';
import {
  StockReservationExplainer,
  usePlaceOrder,
  VietQrPaymentModal,
  type OrderDetailResponse,
} from '@/features/checkout';
import { StorefrontFooter, StorefrontHeader } from '@/features/home';
import { useToast } from '@/shared/ui';

export function DeliveryPage() {
  const { t } = useTranslation('cart');
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { data: cart, isLoading, isError, error, refetch } = useCart();

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>('VIETQR');
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);

  const [createdOrder, setCreatedOrder] = useState<OrderDetailResponse | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  const placeOrderMutation = usePlaceOrder();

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

    const backendPaymentMethod = (() => {
      switch (selectedMethod) {
        case 'COD':
          return 'COD';
        case 'ZALOPAY':
          return 'ZALOPAY';
        case 'VNPAY':
        case 'NAPAS_ATM':
        case 'INTERNATIONAL_CARD':
          return 'VNPAY';
        case 'VIETQR':
        default:
          return 'VIETQR';
      }
    })();

    placeOrderMutation.mutate(
      {
        addressId: cart.deliveryAddress.id,
        paymentMethod: backendPaymentMethod,
        idempotencyKey: crypto.randomUUID(),
      },
      {
        onSuccess: (orderDetail) => {
          showToast({
            type: 'success',
            message: 'Tạo đơn hàng thành công! Đang giữ tồn kho trong 15 phút.',
          });

          const nextAction = orderDetail.activePayment?.nextAction;
          if (nextAction?.type === 'REDIRECT' && nextAction.redirectUrl) {
            const gatewayName = backendPaymentMethod === 'ZALOPAY' ? 'ZaloPay' : 'VNPay';
            showToast({
              type: 'info',
              message: `Đang chuyển hướng sang cổng thanh toán ${gatewayName}...`,
            });
            window.location.assign(nextAction.redirectUrl);
            return;
          }

          if (backendPaymentMethod === 'VIETQR' && orderDetail.activePayment) {
            setCreatedOrder(orderDetail);
            setIsQrModalOpen(true);
          } else {
            void navigate(`/orders/${orderDetail.orderCode}`);
          }
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Không thể tiến hành đặt hàng lúc này.',
          });
        },
      },
    );
  };

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <StorefrontHeader />

      <main className="max-w-storefront mx-auto w-full flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {isLoading ? (
          <CartSkeleton />
        ) : isError ? (
          <div className="rounded-overlay border-destructive-border bg-destructive-light border p-6 text-center">
            <p className="text-body text-destructive font-bold">
              {t('page.loadError', {
                message: error.message || t('page.defaultErrorMessage'),
              })}
            </p>
            <button
              type="button"
              onClick={() => {
                void refetch();
              }}
              className="rounded-overlay bg-primary text-label hover:bg-primary-hover mt-4 px-5 py-2.5 font-bold text-white"
            >
              {t('page.retry')}
            </button>
          </div>
        ) : !cart || cart.selectedItemCount === 0 ? (
          <div className="shadow-xs rounded-overlay border-border mx-auto max-w-lg border bg-white p-8 text-center">
            <div className="rounded-pill bg-primary-subtle text-primary mx-auto flex size-14 items-center justify-center">
              <ShoppingBag className="size-7" />
            </div>
            <h1 className="text-heading text-foreground mt-4 font-bold">
              {t('delivery.noSelectedItems.title')}
            </h1>
            <p className="text-label text-muted-foreground mt-2 leading-relaxed">
              {t('delivery.noSelectedItems.description')}
            </p>
            <Link
              to="/cart"
              className="rounded-overlay bg-primary text-label hover:bg-primary-hover mt-6 inline-flex h-11 items-center justify-center px-6 font-bold text-white transition-colors"
            >
              {t('delivery.noSelectedItems.backToCart')}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Cột trái: Phương thức thanh toán (8 cột) */}
            <div className="space-y-6 lg:col-span-8">
              <PaymentMethodsCard
                selectedMethod={selectedMethod}
                onSelectMethod={setSelectedMethod}
                isCodEligible={cart.summary.isCodEligible}
                codIneligibilityReason={cart.summary.codIneligibilityReason}
              />
            </div>

            {/* Cột phải: Tóm tắt đơn hàng, Thẻ giữ kho & Địa chỉ (4 cột) */}
            <div className="space-y-4 lg:col-span-4">
              <DeliveryOrderSummaryCard
                vendorGroups={cart.vendorGroups}
                summary={cart.summary}
                selectedItemCount={cart.selectedItemCount}
                onConfirmPayment={handleConfirmPayment}
              />

              <StockReservationExplainer />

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

      {/* Modal quét mã QR sau khi đặt hàng */}
      {createdOrder?.activePayment && (
        <VietQrPaymentModal
          isOpen={isQrModalOpen}
          onClose={() => {
            setIsQrModalOpen(false);
            void navigate(`/orders/${createdOrder.orderCode}`);
          }}
          orderCode={createdOrder.orderCode}
          activePayment={createdOrder.activePayment}
          onPaymentSuccess={() => {
            void navigate(`/orders/${createdOrder.orderCode}`);
          }}
        />
      )}

      <StorefrontFooter />
    </div>
  );
}
