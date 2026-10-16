import { ArrowRight, Eye, EyeOff, Lock, Mail, Phone, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { RegisterFormHeader } from '@/features/auth/components/register-form-header';
import { useRegisterForm } from '@/features/auth/hooks/use-register-form';
import { GoogleIcon } from '@/shared/icons';
import { Button, CheckboxField, DividerLabel, Input } from '@/shared/ui';

export interface RegisterFormProps {
  onRegisterSuccess?: ((email: string) => void) | undefined;
}

export function RegisterForm({ onRegisterSuccess }: RegisterFormProps) {
  const { t } = useTranslation('auth');
  const { form, showPassword, togglePasswordVisibility, isSubmitting, onSubmit } = useRegisterForm({
    onRegisterSuccess,
  });

  const {
    register,
    formState: { errors },
  } = form;

  return (
    <div className="mx-auto w-full max-w-[420px] space-y-6">
      <RegisterFormHeader />

      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        {/* Field fullName */}
        <div className="space-y-1.5">
          <label htmlFor="register-fullName" className="text-foreground text-body font-medium">
            {t('register.fullNameLabel', 'Họ và tên')}
          </label>
          <div className="relative">
            <span className="text-muted-foreground pointer-events-none absolute left-0 top-0 flex h-11 items-center pl-3">
              <User className="size-4" />
            </span>
            <Input
              id="register-fullName"
              {...register('fullName')}
              type="text"
              autoComplete="name"
              placeholder="Nguyễn Văn A"
              error={errors.fullName?.message}
              className="rounded-overlay h-11 pl-10"
            />
          </div>
        </div>

        {/* Row with 2-column grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Field phoneNumber */}
          <div className="space-y-1.5">
            <label htmlFor="register-phoneNumber" className="text-foreground text-body font-medium">
              {t('register.phoneLabel', 'Số điện thoại')}
            </label>
            <div className="relative">
              <span className="text-muted-foreground pointer-events-none absolute left-0 top-0 flex h-11 items-center pl-3">
                <Phone className="size-4" />
              </span>
              <Input
                id="register-phoneNumber"
                {...register('phoneNumber')}
                type="tel"
                autoComplete="tel"
                placeholder="09xx xxx xxx"
                error={errors.phoneNumber?.message}
                className="rounded-overlay h-11 pl-10"
              />
            </div>
          </div>

          {/* Field email */}
          <div className="space-y-1.5">
            <label htmlFor="register-email" className="text-foreground text-body font-medium">
              {t('register.emailLabel', 'Email')}
            </label>
            <div className="relative">
              <span className="text-muted-foreground pointer-events-none absolute left-0 top-0 flex h-11 items-center pl-3">
                <Mail className="size-4" />
              </span>
              <Input
                id="register-email"
                {...register('email')}
                type="email"
                autoComplete="email"
                placeholder="email@ocop.vn"
                error={errors.email?.message}
                className="rounded-overlay h-11 pl-10"
              />
            </div>
          </div>
        </div>

        {/* Field password */}
        <div className="space-y-1.5">
          <label htmlFor="register-password" className="text-foreground text-body font-medium">
            {t('register.passwordLabel', 'Mật khẩu')}
          </label>
          <div className="relative">
            <span className="text-muted-foreground pointer-events-none absolute left-0 top-0 flex h-11 items-center pl-3">
              <Lock className="size-4" />
            </span>
            <Input
              id="register-password"
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Tạo mật khẩu"
              error={errors.password?.message}
              className="rounded-overlay h-11 pl-10 pr-10"
            />
            <button
              type="button"
              aria-label={
                showPassword
                  ? t('form.hidePassword', 'Ẩn mật khẩu')
                  : t('form.showPassword', 'Hiện mật khẩu')
              }
              onClick={togglePasswordVisibility}
              className="text-muted-foreground hover:text-foreground absolute right-0 top-0 flex h-11 cursor-pointer items-center pr-3"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        {/* Checkbox agreeTerms */}
        <CheckboxField
          id="register-agree-terms"
          {...register('agreeTerms')}
          error={errors.agreeTerms?.message}
          label={
            <span>
              Bằng việc đăng ký, tôi đồng ý với{' '}
              <Link
                to="/terms"
                onClick={(e) => {
                  e.stopPropagation();
                }}
                className="text-primary font-medium hover:underline"
              >
                Điều khoản
              </Link>{' '}
              và{' '}
              <Link
                to="/privacy"
                onClick={(e) => {
                  e.stopPropagation();
                }}
                className="text-primary font-medium hover:underline"
              >
                Bảo mật
              </Link>{' '}
              của OCOPify.
            </span>
          }
        />

        {/* Submit Button */}
        <Button
          type="submit"
          variant="primary"
          isLoading={isSubmitting}
          className="bg-primary hover:bg-primary-hover text-primary-foreground rounded-overlay flex h-11 w-full items-center justify-center gap-2 font-semibold"
        >
          {isSubmitting ? (
            <span>Đang xử lý...</span>
          ) : (
            <>
              <span>Hoàn tất Đăng ký</span>
              <ArrowRight className="size-4" />
            </>
          )}
        </Button>
      </form>

      {/* Divider */}
      <DividerLabel label={t('register.orDivider') || 'Hoặc'} />

      {/* Google Auth Button */}
      <Button
        type="button"
        variant="secondary"
        className="border-border rounded-overlay h-11 w-full gap-2 border"
      >
        <GoogleIcon className="size-4" />
        <span>Đăng nhập bằng Google</span>
      </Button>

      {/* Bottom Link */}
      <p className="text-muted-foreground text-body text-center">
        Đã có tài khoản?{' '}
        <Link
          to="/login"
          className="text-primary hover:text-primary-hover font-semibold transition-colors"
        >
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
