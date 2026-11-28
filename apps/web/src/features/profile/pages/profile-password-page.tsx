import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuthStore } from '@/entities/session';
import {
  ForgotPasswordModal,
  useChangePassword,
  useRequestSetPasswordOtp,
  useSetPassword,
} from '@/features/auth';
import { useUserProfile } from '@/features/profile/api/use-user-profile';
import { Button, IconButton, Input, useToast } from '@/shared/ui';

const OTP_REGEX = /^\d{6}$/;
const MIN_PASSWORD_LENGTH = 8;

export function ProfilePasswordPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();

  const authUser = useAuthStore((state) => state.user);
  const { data: profile } = useUserProfile();

  const hasPassword = profile?.hasPassword ?? authUser?.hasPassword ?? true;

  const changePasswordMutation = useChangePassword();
  const requestOtpMutation = useRequestSetPasswordOtp();
  const setPasswordMutation = useSetPassword();

  const [currentPassword, setCurrentPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);

  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1_000);
    return () => {
      clearInterval(timer);
    };
  }, [otpCooldown]);

  const handleRequestOtp = (): void => {
    if (otpCooldown > 0 || requestOtpMutation.isPending) return;

    requestOtpMutation.mutate(undefined, {
      onSuccess: (res) => {
        setOtpCooldown(res.cooldownSeconds);
        showToast({
          type: 'success',
          message: t('password.otpSentToast', {
            email: profile?.maskedEmail ?? res.email,
          }),
        });
      },
      onError: (err) => {
        showToast({
          type: 'error',
          message: err.message || 'Không thể gửi mã xác thực OTP lúc này.',
        });
      },
    });
  };

  const handleSubmit = (e: React.SyntheticEvent): void => {
    e.preventDefault();

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      showToast({ type: 'error', message: t('password.passwordLength') });
      return;
    }

    if (newPassword !== confirmPassword) {
      showToast({ type: 'error', message: t('password.passwordMismatch') });
      return;
    }

    if (!hasPassword) {
      if (!OTP_REGEX.test(otp.trim())) {
        showToast({ type: 'error', message: t('password.otpRequired') });
        return;
      }

      setPasswordMutation.mutate(
        { otp: otp.trim(), newPassword },
        {
          onSuccess: () => {
            showToast({ type: 'success', message: t('password.setSuccess') });
            setOtp('');
            setOtpCooldown(0);
            setNewPassword('');
            setConfirmPassword('');
          },
          onError: (err) => {
            showToast({
              type: 'error',
              message: err.message || 'Không thể thiết lập mật khẩu. Vui lòng kiểm tra mã OTP.',
            });
          },
        },
      );
      return;
    }

    if (!currentPassword) {
      showToast({ type: 'error', message: 'Vui lòng nhập mật khẩu hiện tại' });
      return;
    }

    changePasswordMutation.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('password.changeSuccess') });
          setCurrentPassword('');
          setNewPassword('');
          setConfirmPassword('');
        },
        onError: (err: { message?: string }) => {
          showToast({
            type: 'error',
            message: err.message ?? 'Mật khẩu hiện tại không đúng hoặc không hợp lệ',
          });
        },
      },
    );
  };

  const isPending = hasPassword ? changePasswordMutation.isPending : setPasswordMutation.isPending;

  return (
    <div className="bg-card rounded-surface border-border/60 shadow-xs border p-6 sm:p-8">
      {/* Header */}
      <div className="border-border/40 border-b pb-5">
        <h1 className="text-foreground text-heading font-semibold">
          {hasPassword ? t('password.title') : t('password.setTitle')}
        </h1>
        <p className="text-muted-foreground text-body mt-1">
          {hasPassword ? t('password.subtitle') : t('password.setSubtitle')}
        </p>
      </div>

      {/* Form Container */}
      <div className="pt-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          {hasPassword ? (
            /* Current Password */
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label
                htmlFor="currentPasswordInput"
                className="text-muted-foreground text-body w-36 shrink-0 sm:text-right"
              >
                {t('password.currentPassword')}
              </label>
              <div className="sm:pl-6">
                <div className="max-w-field w-full">
                  <Input
                    id="currentPasswordInput"
                    type={showCurrent ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                    }}
                    placeholder="Nhập mật khẩu hiện tại"
                    endAction={
                      <IconButton
                        size="sm"
                        label={showCurrent ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        icon={
                          showCurrent ? <EyeOff className="size-4" /> : <Eye className="size-4" />
                        }
                        onClick={() => {
                          setShowCurrent(!showCurrent);
                        }}
                      />
                    }
                  />
                </div>
                <div className="mt-1">
                  <Button
                    variant="ghost"
                    size="xs"
                    className="text-primary"
                    onClick={() => {
                      setIsForgotModalOpen(true);
                    }}
                  >
                    Quên mật khẩu?
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            /* Email OTP Verification for Initial Password Setup (B1 / D7) */
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
              <label
                htmlFor="setPasswordOtpInput"
                className="text-muted-foreground text-body w-36 shrink-0 sm:pt-2.5 sm:text-right"
              >
                {t('password.otpLabel')}
              </label>
              <div className="flex-1 space-y-2 sm:pl-6">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="max-w-field min-w-0 flex-1">
                    <Input
                      id="setPasswordOtpInput"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) => {
                        setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                      }}
                      placeholder={t('password.otpPlaceholder')}
                      startIcon={<KeyRound className="size-4" />}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={otpCooldown > 0 || requestOtpMutation.isPending}
                    onClick={handleRequestOtp}
                  >
                    {requestOtpMutation.isPending
                      ? t('password.sendingOtp')
                      : otpCooldown > 0
                        ? t('password.resendOtpCountdown', { seconds: otpCooldown })
                        : t('password.sendOtpBtn')}
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* New Password */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="newPasswordInput"
              className="text-muted-foreground text-body w-36 shrink-0 sm:text-right"
            >
              {t('password.newPassword')}
            </label>
            <div className="sm:pl-6">
              <div className="max-w-field w-full">
                <Input
                  id="newPasswordInput"
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                  }}
                  placeholder="Nhập mật khẩu mới"
                  endAction={
                    <IconButton
                      size="sm"
                      label={showNew ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      icon={showNew ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      onClick={() => {
                        setShowNew(!showNew);
                      }}
                    />
                  }
                />
              </div>
            </div>
          </div>

          {/* Confirm Password */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="confirmPasswordInput"
              className="text-muted-foreground text-body w-36 shrink-0 sm:text-right"
            >
              {t('password.confirmPassword')}
            </label>
            <div className="sm:pl-6">
              <div className="max-w-field w-full">
                <Input
                  id="confirmPasswordInput"
                  type={showConfirm ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                  }}
                  placeholder="Nhập lại mật khẩu mới"
                  endAction={
                    <IconButton
                      size="sm"
                      label={showConfirm ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      icon={
                        showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />
                      }
                      onClick={() => {
                        setShowConfirm(!showConfirm);
                      }}
                    />
                  }
                />
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center">
            <div className="hidden w-36 shrink-0 sm:block" />
            <div className="sm:pl-6">
              <Button type="submit" disabled={isPending}>
                {isPending
                  ? 'Đang cập nhật...'
                  : hasPassword
                    ? t('password.confirmBtn')
                    : t('password.setBtn')}
              </Button>
            </div>
          </div>
        </form>
      </div>

      <ForgotPasswordModal
        isOpen={isForgotModalOpen}
        onClose={() => {
          setIsForgotModalOpen(false);
        }}
      />
    </div>
  );
}
