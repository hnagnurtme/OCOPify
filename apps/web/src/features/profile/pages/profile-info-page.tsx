import { useQueryClient } from '@tanstack/react-query';
import { Camera, Loader2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuthStore } from '@/entities/session';
import {
  USER_PROFILE_QUERY_KEY,
  useUpdateProfile,
  useUploadAvatar,
  useUserProfile,
} from '@/features/profile/api';
import type { UserProfileData } from '@/features/profile/types';
import { Badge, Button, Input, Select, useToast } from '@/shared/ui';

export function ProfileInfoPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const { data: profile, isLoading } = useUserProfile();
  const updateProfileMutation = useUpdateProfile();
  const uploadAvatarMutation = useUploadAvatar();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'OTHER'>('MALE');
  const [day, setDay] = useState('15');
  const [month, setMonth] = useState('8');
  const [year, setYear] = useState('1990');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setPhoneNumber(profile.phoneNumber ?? '');
      if (profile.gender) setGender(profile.gender);
      if (profile.avatarUrl) setAvatarPreview(profile.avatarUrl);

      if (profile.dateOfBirth) {
        const parts = profile.dateOfBirth.split('-');
        if (parts.length === 3) {
          setYear(parts[0] ?? '1990');
          setMonth(String(Number(parts[1]) || 1));
          setDay(String(Number(parts[2]) || 1));
        }
      }
    }
  }, [profile]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast({ type: 'error', message: t('info.avatarTooLarge') });
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      showToast({ type: 'error', message: t('info.avatarInvalidFormat') });
      return;
    }

    setUploadProgress(0);
    uploadAvatarMutation.mutate(
      {
        file,
        onProgress: (percent) => {
          setUploadProgress(percent);
        },
      },
      {
        onSuccess: (publicUrl) => {
          setAvatarPreview(publicUrl);
          showToast({ type: 'success', message: t('info.avatarUploadSuccess') });

          // Cập nhật ngay lập tức avatar trên authStore và user-profile cache để Header cập nhật tức thì
          if (currentUser) {
            setUser({
              ...currentUser,
              avatarUrl: publicUrl,
            });
          }
          queryClient.setQueryData(USER_PROFILE_QUERY_KEY, (old: UserProfileData | undefined) =>
            old ? { ...old, avatarUrl: publicUrl } : undefined,
          );
        },
        onError: (err) => {
          const message = err instanceof Error ? err.message : t('info.avatarUploadFailed');
          showToast({ type: 'error', message });
        },
      },
    );
  };

  const handleSave = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      showToast({ type: 'error', message: 'Vui lòng nhập tên của bạn' });
      return;
    }

    const formattedMonth = month.padStart(2, '0');
    const formattedDay = day.padStart(2, '0');
    const dateOfBirth = `${year}-${formattedMonth}-${formattedDay}`;

    updateProfileMutation.mutate(
      {
        fullName: fullName.trim(),
        phoneNumber: phoneNumber.trim() || null,
        gender,
        dateOfBirth,
        avatarUrl: avatarPreview,
      },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('info.updateSuccess') });
        },
        onError: (err) => {
          showToast({ type: 'error', message: err.message || t('info.updateFailed') });
        },
      },
    );
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="border-primary rounded-pill size-8 animate-spin border-2 border-t-transparent" />
      </div>
    );
  }

  const days = Array.from({ length: 31 }, (_, i) => String(i + 1));
  const months = Array.from({ length: 12 }, (_, i) => String(i + 1));
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 80 }, (_, i) => String(currentYear - i));

  return (
    <div className="bg-card rounded-surface border-border/60 shadow-xs border p-6 sm:p-8">
      {/* 1. Page Header */}
      <div className="border-border/40 border-b pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-foreground text-heading font-semibold">{t('info.title')}</h1>
            <p className="text-muted-foreground text-body mt-1">{t('info.subtitle')}</p>
          </div>
          <Badge tone="success" className="gap-1.5 px-2.5 py-1 font-medium">
            <span className="bg-success rounded-pill inline-block size-1.5" />
            Tài khoản đã kích hoạt
          </Badge>
        </div>
      </div>

      {/* 2. Main Content Split: Form on Left, Avatar on Right */}
      <div className="flex flex-col-reverse gap-8 pt-8 lg:flex-row lg:items-center">
        {/* Left: Form */}
        <form onSubmit={handleSave} className="w-full max-w-xl space-y-6">
          {/* Tên đăng nhập */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="text-muted-foreground text-body w-32 shrink-0 sm:text-right">
              {t('info.username')}
            </span>
            <div className="sm:pl-6">
              <span className="text-foreground text-body font-medium">
                {profile?.username ?? 'user'}
              </span>
            </div>
          </div>

          {/* Tên */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="fullNameInput"
              className="text-muted-foreground text-body w-32 shrink-0 sm:text-right"
            >
              {t('info.name')}
            </label>
            <div className="max-w-field w-full sm:pl-6">
              <Input
                id="fullNameInput"
                type="text"
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                }}
                placeholder={t('info.namePlaceholder')}
              />
            </div>
          </div>

          {/* Email */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="text-muted-foreground text-body w-32 shrink-0 sm:text-right">
              {t('info.email')}
            </span>
            <div className="flex flex-wrap items-center gap-2.5 sm:pl-6">
              <span className="text-foreground text-body font-medium">
                {profile?.maskedEmail ?? profile?.email ?? 'Chưa liên kết'}
              </span>
              {profile?.email && (
                <Badge tone="success" className="font-medium">
                  Đã xác thực
                </Badge>
              )}
            </div>
          </div>

          {/* Số điện thoại */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="phoneNumberInput"
              className="text-muted-foreground text-body w-32 shrink-0 sm:text-right"
            >
              {t('info.phone')}
            </label>
            <div className="max-w-field flex w-full flex-wrap items-center gap-2.5 sm:pl-6">
              <Input
                id="phoneNumberInput"
                type="text"
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(e.target.value);
                }}
                placeholder="VD: 0987654321"
                className="flex-1"
              />
              {phoneNumber.trim() ? (
                <Badge tone="primary" className="font-medium">
                  Đã liên kết
                </Badge>
              ) : (
                <Badge tone="neutral" className="font-medium">
                  Chưa liên kết
                </Badge>
              )}
            </div>
          </div>

          {/* Giới tính (Radio) */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="text-muted-foreground text-body w-32 shrink-0 sm:text-right">
              {t('info.gender')}
            </span>
            <div className="flex items-center gap-6 sm:pl-6">
              <label className="text-foreground-secondary text-body flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="gender"
                  value="MALE"
                  checked={gender === 'MALE'}
                  onChange={() => {
                    setGender('MALE');
                  }}
                  className="accent-primary"
                />
                <span>{t('info.male')}</span>
              </label>
              <label className="text-foreground-secondary text-body flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="gender"
                  value="FEMALE"
                  checked={gender === 'FEMALE'}
                  onChange={() => {
                    setGender('FEMALE');
                  }}
                  className="accent-primary"
                />
                <span>{t('info.female')}</span>
              </label>
              <label className="text-foreground-secondary text-body flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="gender"
                  value="OTHER"
                  checked={gender === 'OTHER'}
                  onChange={() => {
                    setGender('OTHER');
                  }}
                  className="accent-primary"
                />
                <span>{t('info.other')}</span>
              </label>
            </div>
          </div>

          {/* Ngày sinh (3 Selects với custom chevron & spacing cân đối) */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="text-muted-foreground text-body w-32 shrink-0 sm:text-right">
              {t('info.dob')}
            </span>
            <div className="flex items-center gap-3 sm:pl-6">
              {/* Ngày */}
              <div className="w-24">
                <Select
                  aria-label={t('info.day')}
                  value={day}
                  onChange={(e) => {
                    setDay(e.target.value);
                  }}
                  options={days.map((d) => ({ value: d, label: d }))}
                />
              </div>

              {/* Tháng */}
              <div className="w-36">
                <Select
                  aria-label={t('info.month')}
                  value={month}
                  onChange={(e) => {
                    setMonth(e.target.value);
                  }}
                  options={months.map((m) => ({ value: m, label: `${t('info.month')} ${m}` }))}
                />
              </div>

              {/* Năm */}
              <div className="w-28">
                <Select
                  aria-label={t('info.year')}
                  value={year}
                  onChange={(e) => {
                    setYear(e.target.value);
                  }}
                  options={years.map((y) => ({ value: y, label: y }))}
                />
              </div>
            </div>
          </div>

          {/* Nút Lưu */}
          <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:items-center">
            <div className="hidden w-32 shrink-0 sm:block" />
            <div className="sm:pl-6">
              <Button
                type="submit"
                disabled={updateProfileMutation.isPending || uploadAvatarMutation.isPending}
              >
                {updateProfileMutation.isPending ? t('info.saving') : t('info.save')}
              </Button>
            </div>
          </div>
        </form>

        {/* Right: Avatar Preview & Upload */}
        <div className="border-border/40 flex flex-1 flex-col items-center justify-center border-b pb-8 lg:self-center lg:border-b-0 lg:border-l lg:py-6 lg:pl-10">
          <div className="group relative">
            <div className="border-border/60 bg-muted/20 rounded-pill group-hover:border-primary/50 relative flex size-44 items-center justify-center overflow-hidden border shadow-inner transition-all">
              {avatarPreview ? (
                <img
                  src={avatarPreview}
                  alt={fullName || 'Avatar'}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <span className="text-primary text-display font-semibold">
                  {fullName ? fullName.charAt(0).toUpperCase() : 'U'}
                </span>
              )}

              {uploadAvatarMutation.isPending && (
                <div className="bg-overlay text-primary-foreground absolute inset-0 flex flex-col items-center justify-center">
                  <Loader2 className="text-primary-foreground size-7 animate-spin" />
                  <span className="text-label mt-1 font-semibold">{uploadProgress}%</span>
                </div>
              )}
            </div>

            {/* Quick action camera button on corner of avatar */}
            <button
              type="button"
              disabled={uploadAvatarMutation.isPending}
              onClick={() => fileInputRef.current?.click()}
              aria-label={t('info.selectImage')}
              className="bg-card text-foreground-secondary hover:text-primary hover:bg-muted shadow-xs border-border/80 rounded-pill absolute bottom-1 right-1 flex size-10 cursor-pointer items-center justify-center border transition-all active:scale-95"
            >
              <Camera className="size-5" />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpeg,.jpg,.png,.webp"
            className="hidden"
            onChange={handleImageChange}
          />

          <Button
            variant="outline"
            className="mt-5 gap-2"
            disabled={uploadAvatarMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="size-4" />
            <span>
              {uploadAvatarMutation.isPending ? t('info.avatarUploading') : t('info.selectImage')}
            </span>
          </Button>

          <p className="text-muted-foreground text-caption mt-3 max-w-xs text-center leading-relaxed">
            {t('info.imageConstraint')}
          </p>
        </div>
      </div>
    </div>
  );
}
