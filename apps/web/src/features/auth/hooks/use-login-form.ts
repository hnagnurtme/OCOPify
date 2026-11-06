import { zodResolver } from '@hookform/resolvers/zod';
import { useState, useMemo } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import type { PlatformDesk } from '@repo/shared-types';

import { useLogin } from '@/features/auth/api/use-login';
import { createLoginSchema } from '@/features/auth/schemas/login.schema';
import type { LoginFormValues } from '@/features/auth/types';
import { ApiError } from '@/lib/http/client';
import { useToast } from '@/shared/ui';

/** Where each platform desk starts (plan/10 Q46). */
const DESK_HOME: Record<PlatformDesk, string> = {
  COMPLIANCE: '/compliance',
  FINANCE: '/finance',
  DISPUTE: '/disputes',
};

export interface UseLoginFormReturn {
  form: UseFormReturn<LoginFormValues>;
  showPassword: boolean;
  togglePasswordVisibility: () => void;
  isSubmitting: boolean;
  onSubmit: (e?: React.BaseSyntheticEvent) => Promise<void>;
}

/**
 * Where `?next=` may point.
 *
 * A relative path inside this app and nothing else: taking the parameter as
 * given would turn the login page into an open redirect, and `//evil.test` is
 * a path a browser reads as another origin.
 */
function safeNextPath(raw: string | null): string | undefined {
  if (raw === null || raw === '') return undefined;
  if (!raw.startsWith('/') || raw.startsWith('//')) return undefined;
  return raw;
}

export function useLoginForm(): UseLoginFormReturn {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { showToast } = useToast();
  const [showPassword, setShowPassword] = useState(false);

  const schema = useMemo(() => createLoginSchema(t), [t]);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', rememberMe: false },
  });

  const loginMutation = useLogin();

  const handleFormSubmit = form.handleSubmit((data) => {
    loginMutation.mutate(
      { email: data.email, password: data.password },
      {
        onSuccess: ({ user, context }) => {
          /*
           * An explicit destination wins over the role default: somebody who
           * came here from "Đăng ký bán hàng OCOP" is mid-application, and
           * dropping them on the storefront loses the thread.
           */
          const next = safeNextPath(params.get('next'));
          if (next !== undefined) {
            void navigate(next, { replace: true });
            return;
          }

          const role = (user as typeof user | undefined)?.role;
          if (role === 'PLATFORM_ADMIN') {
            // Desk staff land on their desk (DR-0043); the full admin on the
            // platform overview (DR-0041).
            const desk = (context as typeof context | undefined)?.platformDesk ?? null;
            void navigate(desk === null ? '/admin' : DESK_HOME[desk], { replace: true });
            return;
          }

          /*
           * The membership decides, not the role column: an applicant keeps
           * `CUSTOMER` after approval, and a `VENDOR_ADMIN` row with no ACTIVE
           * membership holds no vendor ability — sending either one to
           * `/vendor` on the strength of the role let `RouteGuard` bounce them
           * straight back to `/`, which read as a failed login.
           */
          const activeVendorId = (context as typeof context | undefined)?.activeVendorId;
          if (activeVendorId !== null && activeVendorId !== undefined) {
            void navigate('/vendor', { replace: true });
            return;
          }

          void navigate('/', { replace: true });
        },
        onError: (error) => {
          if (error instanceof ApiError) {
            if (error.invalidParams && error.invalidParams.length > 0) {
              error.invalidParams.forEach((param) => {
                if (param.name === 'email' || param.name === 'password') {
                  form.setError(param.name, { message: param.reason });
                }
              });
            } else {
              showToast({ type: 'error', message: error.message });
            }
          } else {
            showToast({ type: 'error', message: t('validation.defaultError') });
          }
        },
      },
    );
  });

  const togglePasswordVisibility = (): void => {
    setShowPassword((prev) => !prev);
  };

  return {
    form,
    showPassword,
    togglePasswordVisibility,
    isSubmitting: loginMutation.isPending,
    onSubmit: handleFormSubmit,
  };
}
