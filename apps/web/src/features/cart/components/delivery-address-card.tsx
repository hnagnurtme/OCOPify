import { MapPin } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { CartDetailResponse } from '@/features/cart/types';

import { AddressSelectionModal } from './address-selection-modal';

interface DeliveryAddressCardProps {
  deliveryAddress: CartDetailResponse['deliveryAddress'];
}

export function DeliveryAddressCard({ deliveryAddress }: DeliveryAddressCardProps) {
  const { t } = useTranslation('cart');
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <div className="shadow-xs mb-4 rounded-2xl border border-gray-100 bg-white p-4">
        <div className="flex items-center justify-between border-b border-[#E6F0E8] pb-2">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#1E6915]" />
            <h3 className="text-sm font-bold text-[#151E19]">{t('address.title')}</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsModalOpen(true);
            }}
            className="cursor-pointer text-xs font-semibold text-[#1E6915] hover:underline"
          >
            {deliveryAddress ? t('address.change') : t('address.add')}
          </button>
        </div>

        {deliveryAddress ? (
          <div className="mt-3 space-y-1">
            <div className="text-xs font-bold text-gray-900">
              {deliveryAddress.recipientName} • {deliveryAddress.recipientPhone}
            </div>
            <p className="text-xs leading-relaxed text-[#66736B]">
              {deliveryAddress.fullAddressText ||
                (deliveryAddress.districtName
                  ? `${deliveryAddress.streetAddress}, ${deliveryAddress.wardName}, ${deliveryAddress.districtName}, ${deliveryAddress.provinceName}`
                  : `${deliveryAddress.streetAddress}, ${deliveryAddress.wardName}, ${deliveryAddress.provinceName}`)}
            </p>
          </div>
        ) : (
          <div className="mt-3">
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-700">
              {t('address.noAddressNotice')}
            </p>
          </div>
        )}
      </div>

      {isModalOpen && (
        <AddressSelectionModal
          isOpen={isModalOpen}
          currentAddressId={deliveryAddress?.id}
          onClose={() => {
            setIsModalOpen(false);
          }}
        />
      )}
    </>
  );
}
