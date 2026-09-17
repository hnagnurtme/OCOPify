import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui';

interface LoginSubmitButtonProps {
  isCustomer: boolean;
  isSubmitting: boolean;
}

export function LoginSubmitButton({ isCustomer, isSubmitting }: LoginSubmitButtonProps) {
  const { t } = useTranslation('auth');

  return (
    <Button type="submit" isLoading={isSubmitting} className="w-full">
      <span>
        {isSubmitting
          ? t('form.submitting')
          : isCustomer
            ? t('form.customer.submit')
            : t('form.vendor.submit')}
      </span>
      <ArrowRight className="h-4 w-4" />
    </Button>
  );
}
