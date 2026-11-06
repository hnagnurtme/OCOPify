import { Phone } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { LoginFormValues } from '@/features/auth/types';
import { Input } from '@/shared/ui';

interface LoginIdentityInputProps {
  form: UseFormReturn<LoginFormValues>;
}

export function LoginIdentityInput({ form }: LoginIdentityInputProps) {
  const { t } = useTranslation('auth');
  const {
    register,
    formState: { errors },
  } = form;

  return (
    <div className="space-y-1.5">
      <label htmlFor="auth-identity" className="text-foreground text-body font-medium">
        {t('form.identityLabel')}
      </label>
      <Input
        id="auth-identity"
        {...register('email')}
        type="text"
        size="lg"
        autoComplete="username"
        placeholder={t('form.identityPlaceholder')}
        error={errors.email?.message}
        startIcon={<Phone className="size-4" />}
      />
    </div>
  );
}
