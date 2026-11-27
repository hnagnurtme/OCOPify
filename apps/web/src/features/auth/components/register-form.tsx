import { ArrowRight, Eye, EyeOff, Lock, Mail, Phone, User } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import { RegisterFormHeader } from '@/features/auth/components/register-form-header';
import { useRegisterForm } from '@/features/auth/hooks/use-register-form';
import { buildGoogleOAuthStartUrl } from '@/features/auth/utils/post-auth-redirect';
import { GoogleIcon } from '@/shared/icons';
import { Button, CheckboxField, DividerLabel, IconButton, Input } from '@/shared/ui';

export interface RegisterFormProps {
  onRegisterSuccess?: ((email: string) => void) | undefined;
}

export function RegisterForm({ onRegisterSuccess }: RegisterFormProps) {
  const { t } = useTranslation('auth');
  const [params] = useSearchParams();
  const [isRedirectingGoogle, setIsRedirectingGoogle] = useState(false);
  const { form, showPassword, togglePasswordVisibility, isSubmitting, onSubmit } = useRegisterForm({
    onRegisterSuccess,
  });

  const handleGoogleSignUp = (): void => {
    if (isRedirectingGoogle) return;
    setIsRedirectingGoogle(true);
    window.location.assign(buildGoogleOAuthStartUrl(params.get('next')));
  };

  const {
    register,
    formState: { errors },
  } = form;

  return (
    <div className="max-w-form mx-auto w-full space-y-6">
      <RegisterFormHeader />

      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        {/*
          One field per row and the icon in `Input`'s own slot (Figma 268:10583).
          The icon used to sit in a span placed before the input, and the input's
          own background, painted later, covered it: the padding stayed and the
          icon was gone.
        */}
        <Input
          id="register-fullName"
          {...register('fullName')}
          label={t('register.fullNameLabel', 'Họ và tên')}
          size="lg"
          type="text"
          autoComplete="name"
          placeholder="Nguyễn Văn A"
          startIcon={<User className="size-4" />}
          error={errors.fullName?.message}
        />

        <Input
          id="register-phoneNumber"
          {...register('phoneNumber')}
          label={t('register.phoneLabel', 'Số điện thoại')}
          size="lg"
          type="tel"
          autoComplete="tel"
          placeholder="09xx xxx xxx"
          startIcon={<Phone className="size-4" />}
          error={errors.phoneNumber?.message}
        />

        <Input
          id="register-email"
          {...register('email')}
          label={t('register.emailLabel', 'Email')}
          size="lg"
          type="email"
          autoComplete="email"
          placeholder="email@ocop.vn"
          startIcon={<Mail className="size-4" />}
          error={errors.email?.message}
        />

        <Input
          id="register-password"
          {...register('password')}
          label={t('register.passwordLabel', 'Mật khẩu')}
          size="lg"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="Tạo mật khẩu"
          startIcon={<Lock className="size-4" />}
          endAction={
            <IconButton
              variant="ghost"
              label={
                showPassword
                  ? t('form.hidePassword', 'Ẩn mật khẩu')
                  : t('form.showPassword', 'Hiện mật khẩu')
              }
              icon={showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              onClick={togglePasswordVisibility}
            />
          }
          error={errors.password?.message}
        />

        <Input
          id="register-confirmPassword"
          {...register('confirmPassword')}
          label={t('register.confirmPasswordLabel', 'Xác nhận mật khẩu')}
          size="lg"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder={t('register.confirmPasswordPlaceholder', 'Nhập lại mật khẩu')}
          startIcon={<Lock className="size-4" />}
          error={errors.confirmPassword?.message}
        />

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
        <Button type="submit" variant="primary" size="lg" isFullWidth isLoading={isSubmitting}>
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
      {/* White with a border, as Figma draws it: the green secondary fill made
          a second sign-in path read as the form's main action. */}
      <Button
        type="button"
        variant="outline"
        size="lg"
        isFullWidth
        isLoading={isRedirectingGoogle}
        onClick={handleGoogleSignUp}
      >
        <GoogleIcon className="size-4" />
        <span>{isRedirectingGoogle ? t('form.googleRedirecting') : t('form.googleAuth')}</span>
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
