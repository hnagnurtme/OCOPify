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
      <div className="shadow-xs rounded-overlay border-border mb-4 border bg-white p-4">
        <div className="border-border flex items-center justify-between border-b pb-2">
          <div className="flex items-center gap-2">
            <MapPin className="text-primary size-4" />
            <h3 className="text-body text-foreground font-bold">{t('address.title')}</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsModalOpen(true);
            }}
            className="text-label text-primary cursor-pointer font-semibold hover:underline"
          >
            {deliveryAddress ? t('address.change') : t('address.add')}
          </button>
        </div>

        {deliveryAddress ? (
          <div className="mt-3 space-y-1">
            <div className="text-label text-foreground font-bold">
              {deliveryAddress.recipientName} • {deliveryAddress.recipientPhone}
            </div>
            <p className="text-label text-muted-foreground leading-relaxed">
              {deliveryAddress.fullAddressText ||
                (deliveryAddress.districtName
                  ? `${deliveryAddress.streetAddress}, ${deliveryAddress.wardName}, ${deliveryAddress.districtName}, ${deliveryAddress.provinceName}`
                  : `${deliveryAddress.streetAddress}, ${deliveryAddress.wardName}, ${deliveryAddress.provinceName}`)}
            </p>
          </div>
        ) : (
          <div className="mt-3">
            <p className="rounded-surface border-warning-border bg-warning-light text-label text-warning border p-2.5">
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
