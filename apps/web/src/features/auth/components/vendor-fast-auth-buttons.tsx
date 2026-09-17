import { KeyRound, MessageSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui';

export function VendorFastAuthButtons() {
  const { t } = useTranslation('auth');

  return (
    <>
      <Button variant="outline" size="xs" className="w-full font-medium">
        <KeyRound className="text-primary h-4 w-4" />
        {t('form.vendor.fastAuthSmartCa')}
      </Button>
      <Button variant="outline" size="xs" className="w-full font-medium">
        <MessageSquare className="text-primary h-4 w-4" />
        {t('form.vendor.fastAuthOtp')}
      </Button>
    </>
  );
}
