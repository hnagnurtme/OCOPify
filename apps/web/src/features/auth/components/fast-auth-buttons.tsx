import { useTranslation } from 'react-i18next';

import { DividerLabel } from '@/shared/ui';

import { CustomerFastAuthButtons } from './customer-fast-auth-buttons';
import { VendorFastAuthButtons } from './vendor-fast-auth-buttons';

interface FastAuthButtonsProps {
  role: 'customer' | 'vendor';
}

export function FastAuthButtons({ role }: FastAuthButtonsProps) {
  const { t } = useTranslation('auth');
  const isCustomer = role === 'customer';

  return (
    <div className="space-y-3">
      <DividerLabel
        label={isCustomer ? t('form.customer.orFastAuth') : t('form.vendor.orFastAuth')}
      />
      <div className="grid grid-cols-2 gap-3 pt-1">
        {isCustomer ? <CustomerFastAuthButtons /> : <VendorFastAuthButtons />}
      </div>
    </div>
  );
}
