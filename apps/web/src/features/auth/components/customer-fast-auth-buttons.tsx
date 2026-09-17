import { MessageSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { GoogleIcon } from '@/shared/icons';
import { Button } from '@/shared/ui';

export function CustomerFastAuthButtons() {
  const { t } = useTranslation('auth');

  return (
    <>
      <Button variant="outline" size="xs" className="w-full font-medium">
        <GoogleIcon />
        {t('form.customer.fastAuthGoogle')}
      </Button>
      <Button variant="outline" size="xs" className="w-full font-medium">
        <MessageSquare className="text-primary h-4 w-4" />
        {t('form.customer.fastAuthOtp')}
      </Button>
    </>
  );
}
