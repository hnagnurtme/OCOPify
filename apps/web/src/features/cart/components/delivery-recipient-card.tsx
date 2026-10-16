import { useTranslation } from 'react-i18next';

import type { CartDetailResponse } from '@/features/cart/types';

import { AddressSelectionModal } from './address-selection-modal';

interface DeliveryRecipientCardProps {
  deliveryAddress: CartDetailResponse['deliveryAddress'];
  isModalOpen: boolean;
  onOpenModal: () => void;
  onCloseModal: () => void;
}

export function DeliveryRecipientCard({
  deliveryAddress,
  isModalOpen,
  onOpenModal,
  onCloseModal,
}: DeliveryRecipientCardProps) {
  const { t } = useTranslation('cart');

  const formattedAddress =
    deliveryAddress?.fullAddressText ??
    (deliveryAddress
      ? deliveryAddress.districtName
        ? `${deliveryAddress.streetAddress}, ${deliveryAddress.wardName}, ${deliveryAddress.districtName}, ${deliveryAddress.provinceName}`
        : `${deliveryAddress.streetAddress}, ${deliveryAddress.wardName}, ${deliveryAddress.provinceName}`
      : '');

  return (
    <>
      <section
        aria-labelledby="delivery-recipient-heading"
        className="shadow-xs rounded-xl border border-gray-100 bg-white p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 id="delivery-recipient-heading" className="text-sm font-semibold text-[#151E19]">
            {t('delivery.recipient.title')}
          </h3>
          <button
            type="button"
            onClick={onOpenModal}
            className="cursor-pointer text-xs font-semibold text-[#1E6915] hover:underline"
          >
            {deliveryAddress ? t('delivery.recipient.change') : t('delivery.recipient.addAddress')}
          </button>
        </div>

        {deliveryAddress ? (
          <div className="mt-2 space-y-1 text-[13px] text-[#66736B]">
            <div>
              {deliveryAddress.recipientName} • {deliveryAddress.recipientPhone}
            </div>
            <p className="leading-relaxed">{formattedAddress}</p>
          </div>
        ) : (
          <div className="mt-2.5">
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-700">
              {t('delivery.recipient.noAddressWarning')}
            </p>
          </div>
        )}
      </section>

      {isModalOpen && (
        <AddressSelectionModal
          isOpen={isModalOpen}
          currentAddressId={deliveryAddress?.id}
          onClose={onCloseModal}
        />
      )}
    </>
  );
}
