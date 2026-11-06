import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ForgotPasswordModal, useChangePassword } from '@/features/auth';
import { Button, IconButton, Input, useToast } from '@/shared/ui';

export function ProfilePasswordPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const changePasswordMutation = useChangePassword();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();

    if (!currentPassword) {
      showToast({ type: 'error', message: 'Vui lòng nhập mật khẩu hiện tại' });
      return;
    }

    if (newPassword.length < 8) {
      showToast({ type: 'error', message: t('password.passwordLength') });
      return;
    }

    if (newPassword !== confirmPassword) {
      showToast({ type: 'error', message: t('password.passwordMismatch') });
      return;
    }

    changePasswordMutation.mutate(
      {
        currentPassword,
        newPassword,
      },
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

  return (
    <div className="bg-card rounded-surface border-border/60 shadow-xs border p-6 sm:p-8">
      {/* Header */}
      <div className="border-border/40 border-b pb-5">
        <h1 className="text-foreground text-heading font-semibold">{t('password.title')}</h1>
        <p className="text-muted-foreground text-body mt-1">{t('password.subtitle')}</p>
      </div>

      {/* Form Container */}
      <div className="pt-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Current Password */}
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
                  minLength={8}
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
              <Button type="submit" disabled={changePasswordMutation.isPending}>
                {changePasswordMutation.isPending ? 'Đang cập nhật...' : t('password.confirmBtn')}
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
