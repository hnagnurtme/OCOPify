import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  User,
  Store,
  Shield,
  ArrowRight,
  KeyRound,
  MessageSquare,
} from 'lucide-react';

import { useLogin } from '../api/use-login';
import { createLoginSchema, type LoginFormValues } from '../types';
import { cn } from '@/lib/utils';

interface LoginFormProps {
  role: 'customer' | 'vendor';
  onRoleChange: (role: 'customer' | 'vendor') => void;
}

export function LoginForm({ role, onRoleChange }: LoginFormProps): React.JSX.Element {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(createLoginSchema(t)),
    defaultValues: { email: '', password: '', rememberMe: false },
  });

  const loginMutation = useLogin();

  const onSubmit = (data: LoginFormValues) => {
    loginMutation.mutate(
      { email: data.email, password: data.password },
      {
        onSuccess: () => {
          navigate(role === 'vendor' ? '/vendor' : '/', { replace: true });
        },
      },
    );
  };

  const isCustomer = role === 'customer';

  return (
    <div className="w-full max-w-md space-y-6 p-6 sm:p-8">
      {/* 1. Tablist: Chuyển đổi vai trò */}
      <div className="bg-muted border-border flex rounded-xl border p-1">
        <button
          type="button"
          onClick={() => onRoleChange('customer')}
          className={cn(
            'flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold transition-all',
            isCustomer
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <User className="h-4 w-4" />
          {t('roles.customer')}
        </button>
        <button
          type="button"
          onClick={() => onRoleChange('vendor')}
          className={cn(
            'flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-semibold transition-all',
            !isCustomer
              ? 'bg-card text-primary shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Store className="h-4 w-4" />
          {t('roles.vendor')}
        </button>
      </div>

      {/* 2. Tiêu đề Form */}
      <div className="space-y-1">
        <h1 className="text-foreground text-xl font-bold tracking-tight sm:text-2xl">
          {isCustomer ? t('form.customer.title') : t('form.vendor.title')}
        </h1>
        <p className="text-muted-foreground text-xs sm:text-sm">
          {isCustomer ? t('form.customer.subtitle') : t('form.vendor.subtitle')}
        </p>
      </div>

      {/* 3. Form nhập liệu */}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* Field 1: Email hoặc Mã số thuế */}
        <div className="space-y-1.5">
          <label htmlFor="auth-identity" className="text-foreground text-xs font-semibold">
            {isCustomer ? t('form.customer.identityLabel') : t('form.vendor.identityLabel')}
          </label>
          <input
            id="auth-identity"
            {...register('email')}
            type="text"
            placeholder={
              isCustomer
                ? t('form.customer.identityPlaceholder')
                : t('form.vendor.identityPlaceholder')
            }
            className={cn(
              'bg-card w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none transition-colors',
              'focus:border-primary focus:ring-primary/20 focus:ring-2',
              errors.email ? 'border-destructive' : 'border-border',
            )}
          />
          {errors.email && <p className="text-destructive text-xs">{errors.email.message}</p>}
        </div>

        {/* Field 2: Mật khẩu */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="auth-password" className="text-foreground text-xs font-semibold">
              {isCustomer ? t('form.customer.passwordLabel') : t('form.vendor.passwordLabel')}
            </label>
            <button type="button" className="text-primary text-xs font-medium hover:underline">
              {isCustomer ? t('form.customer.forgotPassword') : t('form.vendor.forgotPassword')}
            </button>
          </div>
          <div className="relative">
            <input
              id="auth-password"
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              placeholder={
                isCustomer
                  ? t('form.customer.passwordPlaceholder')
                  : t('form.vendor.passwordPlaceholder')
              }
              className={cn(
                'bg-card w-full rounded-xl border px-3.5 py-2.5 pr-10 text-sm outline-none transition-colors',
                'focus:border-primary focus:ring-primary/20 focus:ring-2',
                errors.password ? 'border-destructive' : 'border-border',
              )}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              onClick={() => setShowPassword(!showPassword)}
              className="text-muted-foreground hover:text-foreground absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="text-destructive text-xs">{errors.password.message}</p>}
        </div>

        {/* Remember Me */}
        <div className="flex items-center gap-2">
          <input
            {...register('rememberMe')}
            type="checkbox"
            id="rememberMe"
            className="border-border text-primary focus:ring-primary h-4 w-4 rounded"
          />
          <label
            htmlFor="rememberMe"
            className="text-muted-foreground cursor-pointer select-none text-xs"
          >
            {isCustomer ? t('form.customer.rememberMe') : t('form.vendor.rememberMe')}
          </label>
        </div>

        {/* Nút Submit */}
        <button
          type="submit"
          disabled={loginMutation.isPending}
          className="bg-primary text-primary-foreground shadow-primary/25 hover:bg-primary-hover active:bg-primary-active flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold shadow-md transition-all disabled:opacity-50"
        >
          <span>
            {loginMutation.isPending
              ? t('form.submitting')
              : isCustomer
                ? t('form.customer.submit')
                : t('form.vendor.submit')}
          </span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      {/* 4. Fast Auth Buttons */}
      <div className="space-y-3">
        <div className="relative flex items-center justify-center">
          <div className="border-border w-full border-t" />
          <span className="bg-card text-muted-foreground absolute px-2 text-[11px] font-semibold uppercase tracking-wider">
            {isCustomer ? t('form.customer.orFastAuth') : t('form.vendor.orFastAuth')}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          {isCustomer ? (
            <>
              <button
                type="button"
                className="border-border bg-card text-foreground hover:bg-muted flex cursor-pointer items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-medium transition-colors"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                {t('form.customer.fastAuthGoogle')}
              </button>
              <button
                type="button"
                className="border-border bg-card text-foreground hover:bg-muted flex cursor-pointer items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-medium transition-colors"
              >
                <MessageSquare className="text-primary h-4 w-4" />
                {t('form.customer.fastAuthOtp')}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="border-border bg-card text-foreground hover:bg-muted flex cursor-pointer items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-medium transition-colors"
              >
                <KeyRound className="text-primary h-4 w-4" />
                {t('form.vendor.fastAuthSmartCa')}
              </button>
              <button
                type="button"
                className="border-border bg-card text-foreground hover:bg-muted flex cursor-pointer items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-medium transition-colors"
              >
                <MessageSquare className="text-primary h-4 w-4" />
                {t('form.vendor.fastAuthOtp')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* 5. Chuyển hướng Đăng ký */}
      <div className="text-muted-foreground text-center text-xs">
        <span>
          {isCustomer ? t('form.customer.noAccountPrompt') : t('form.vendor.noAccountPrompt')}
        </span>
        <button
          type="button"
          className="text-primary ml-1 cursor-pointer font-semibold hover:underline"
        >
          {isCustomer ? t('form.customer.registerAction') : t('form.vendor.registerAction')}
        </button>
      </div>

      {/* 6. Micro Trust Badge */}
      <div className="bg-muted/60 text-muted-foreground border-border/40 flex items-center justify-center gap-2 rounded-xl border p-2.5 text-[11px]">
        <Shield className="text-primary h-4 w-4 shrink-0" />
        <span className="text-center">
          {isCustomer ? t('form.customer.trustBadge') : t('form.vendor.trustBadge')}
        </span>
      </div>
    </div>
  );
}
