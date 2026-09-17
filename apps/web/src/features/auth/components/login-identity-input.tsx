import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { LoginFormValues } from '@/features/auth/types';
import { Input } from '@/shared/ui';

interface LoginIdentityInputProps {
  form: UseFormReturn<LoginFormValues>;
  isCustomer: boolean;
}

export function LoginIdentityInput({ form, isCustomer }: LoginIdentityInputProps) {
  const { t } = useTranslation('auth');
  const {
    register,
    formState: { errors },
  } = form;

  return (
    <Input
      id="auth-identity"
      {...register('email')}
      type="text"
      label={isCustomer ? t('form.customer.identityLabel') : t('form.vendor.identityLabel')}
      placeholder={
        isCustomer ? t('form.customer.identityPlaceholder') : t('form.vendor.identityPlaceholder')
      }
      error={errors.email?.message}
    />
  );
}
