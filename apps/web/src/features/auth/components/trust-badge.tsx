import { Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconText } from '@/shared/ui';

interface TrustBadgeProps {
  role: 'customer' | 'vendor';
}

export function TrustBadge({ role }: TrustBadgeProps) {
  const { t } = useTranslation('auth');
  const isCustomer = role === 'customer';

  return (
    <IconText
      icon={<Shield className="text-primary h-4 w-4 shrink-0" />}
      className="text-2xs bg-muted/60 text-muted-foreground border-border/40 justify-center rounded-xl border p-2.5"
    >
      <span className="text-center">
        {isCustomer ? t('form.customer.trustBadge') : t('form.vendor.trustBadge')}
      </span>
    </IconText>
  );
}
