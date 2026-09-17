import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { LoginFormValues } from '@/features/auth/types';
import { CheckboxField } from '@/shared/ui';

interface RememberMeFieldProps {
  form: UseFormReturn<LoginFormValues>;
  isCustomer: boolean;
}

export function RememberMeField({ form, isCustomer }: RememberMeFieldProps) {
  const { t } = useTranslation('auth');
  const { register } = form;

  return (
    <CheckboxField
      id="rememberMe"
      label={isCustomer ? t('form.customer.rememberMe') : t('form.vendor.rememberMe')}
      {...register('rememberMe')}
    />
  );
}
