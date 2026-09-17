import { useLoginForm } from '@/features/auth/hooks/use-login-form';

import { FastAuthButtons } from './fast-auth-buttons';
import { LoginFormHeader } from './login-form-header';
import { LoginIdentityInput } from './login-identity-input';
import { LoginSubmitButton } from './login-submit-button';
import { PasswordInput } from './password-input';
import { RememberMeField } from './remember-me-field';
import { RoleSelector } from './role-selector';
import { TrustBadge } from './trust-badge';

interface LoginFormProps {
  role: 'customer' | 'vendor';
  onRoleChange: (role: 'customer' | 'vendor') => void;
}

export function LoginForm({ role, onRoleChange }: LoginFormProps) {
  const { form, showPassword, togglePasswordVisibility, isSubmitting, onSubmit } = useLoginForm({
    role,
  });

  const isCustomer = role === 'customer';

  return (
    <div className="w-full max-w-md space-y-6 p-6 sm:p-8">
      <RoleSelector role={role} onRoleChange={onRoleChange} />
      <LoginFormHeader isCustomer={isCustomer} />

      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <LoginIdentityInput form={form} isCustomer={isCustomer} />

        <PasswordInput
          form={form}
          isCustomer={isCustomer}
          showPassword={showPassword}
          togglePasswordVisibility={togglePasswordVisibility}
        />

        <RememberMeField form={form} isCustomer={isCustomer} />
        <LoginSubmitButton isCustomer={isCustomer} isSubmitting={isSubmitting} />
      </form>

      <FastAuthButtons role={role} />
      <TrustBadge role={role} />
    </div>
  );
}
