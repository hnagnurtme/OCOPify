import { Eye, EyeOff } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { LoginFormValues } from '@/features/auth/types';
import { Input } from '@/shared/ui';

import { PasswordHeader } from './password-header';

interface PasswordInputProps {
  form: UseFormReturn<LoginFormValues>;
  isCustomer: boolean;
  showPassword: boolean;
  togglePasswordVisibility: () => void;
}

export function PasswordInput({
  form,
  isCustomer,
  showPassword,
  togglePasswordVisibility,
}: PasswordInputProps) {
  const { t } = useTranslation('auth');
  const {
    register,
    formState: { errors },
  } = form;

  return (
    <div className="space-y-1.5">
      <PasswordHeader isCustomer={isCustomer} />
      <div className="relative">
        <Input
          id="auth-password"
          {...register('password')}
          type={showPassword ? 'text' : 'password'}
          placeholder={
            isCustomer
              ? t('form.customer.passwordPlaceholder')
              : t('form.vendor.passwordPlaceholder')
          }
          error={errors.password?.message}
          className="pr-10"
        />
        <button
          type="button"
          aria-label={showPassword ? t('form.hidePassword') : t('form.showPassword')}
          onClick={togglePasswordVisibility}
          className="text-muted-foreground hover:text-foreground absolute right-3 top-3.5 cursor-pointer"
        >
          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
