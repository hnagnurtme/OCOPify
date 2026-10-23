import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Loader2 } from 'lucide-react';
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
import { useToast } from '@/shared/ui';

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
    <div>
      {/* 1. Page Header */}
      <div className="border-border/40 border-b pb-4">
        <h1 className="text-foreground text-xl font-bold">{t('info.title')}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{t('info.subtitle')}</p>
      </div>

      {/* 2. Main Content Split: Form on Left, Avatar on Right */}
      <div className="flex flex-col-reverse gap-10 pt-8 lg:flex-row lg:items-start">
        {/* Left: Form */}
        <form onSubmit={handleSave} className="flex-1 space-y-6">
          {/* Tên đăng nhập */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="text-muted-foreground w-32 shrink-0 text-sm sm:text-right">
              {t('info.username')}
            </span>
            <div className="sm:pl-6">
              <span className="text-foreground text-sm font-medium">
                {profile?.username ?? 'user'}
              </span>
            </div>
          </div>

          {/* Tên */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="fullNameInput"
              className="text-muted-foreground w-32 shrink-0 text-sm sm:text-right"
            >
              {t('info.name')}
            </label>
            <div className="sm:pl-6">
              <input
                id="fullNameInput"
                type="text"
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                }}
                placeholder={t('info.namePlaceholder')}
                className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full max-w-[380px] rounded-lg border bg-white px-3.5 py-2 text-sm outline-none transition-colors focus:ring-1"
              />
            </div>
          </div>

          {/* Email */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="text-muted-foreground w-32 shrink-0 text-sm sm:text-right">
              {t('info.email')}
            </span>
            <div className="sm:pl-6">
              <span className="text-foreground text-sm font-medium">
                {profile?.maskedEmail ?? profile?.email}
              </span>
            </div>
          </div>

          {/* Số điện thoại */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label
              htmlFor="phoneNumberInput"
              className="text-muted-foreground w-32 shrink-0 text-sm sm:text-right"
            >
              {t('info.phone')}
            </label>
            <div className="sm:pl-6">
              <input
                id="phoneNumberInput"
                type="text"
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(e.target.value);
                }}
                placeholder="VD: 0987654321"
                className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 w-full max-w-[380px] rounded-lg border bg-white px-3.5 py-2 text-sm outline-none transition-colors focus:ring-1"
              />
            </div>
          </div>

          {/* Giới tính (Radio) */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="text-muted-foreground w-32 shrink-0 text-sm sm:text-right">
              {t('info.gender')}
            </span>
            <div className="flex items-center gap-6 sm:pl-6">
              <label className="text-foreground-secondary flex cursor-pointer items-center gap-2 text-sm">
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
              <label className="text-foreground-secondary flex cursor-pointer items-center gap-2 text-sm">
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
              <label className="text-foreground-secondary flex cursor-pointer items-center gap-2 text-sm">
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
            <span className="text-muted-foreground w-32 shrink-0 text-sm sm:text-right">
              {t('info.dob')}
            </span>
            <div className="flex items-center gap-3 sm:pl-6">
              {/* Ngày */}
              <div className="relative">
                <select
                  aria-label={t('info.day')}
                  value={day}
                  onChange={(e) => {
                    setDay(e.target.value);
                  }}
                  className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 h-10 w-24 cursor-pointer appearance-none rounded-lg border bg-white pl-3.5 pr-8 text-sm outline-none transition-colors focus:ring-1"
                >
                  {days.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <ChevronDown className="text-muted-foreground pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2" />
              </div>

              {/* Tháng */}
              <div className="relative">
                <select
                  aria-label={t('info.month')}
                  value={month}
                  onChange={(e) => {
                    setMonth(e.target.value);
                  }}
                  className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 h-10 w-32 cursor-pointer appearance-none rounded-lg border bg-white pl-3.5 pr-8 text-sm outline-none transition-colors focus:ring-1"
                >
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {t('info.month')} {m}
                    </option>
                  ))}
                </select>
                <ChevronDown className="text-muted-foreground pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2" />
              </div>

              {/* Năm */}
              <div className="relative">
                <select
                  aria-label={t('info.year')}
                  value={year}
                  onChange={(e) => {
                    setYear(e.target.value);
                  }}
                  className="border-border/80 text-foreground hover:border-border-strong focus:border-primary focus:ring-primary/20 h-10 w-28 cursor-pointer appearance-none rounded-lg border bg-white pl-3.5 pr-8 text-sm outline-none transition-colors focus:ring-1"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
                <ChevronDown className="text-muted-foreground pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2" />
              </div>
            </div>
          </div>

          {/* Nút Lưu */}
          <div className="sm:pl-38 pt-2">
            <button
              type="submit"
              disabled={updateProfileMutation.isPending || uploadAvatarMutation.isPending}
              className="bg-primary hover:bg-primary-hover rounded-lg px-8 py-2.5 text-sm font-medium text-white transition-colors disabled:opacity-50"
              style={{ backgroundColor: '#1E4D2B' }}
            >
              {updateProfileMutation.isPending ? t('info.saving') : t('info.save')}
            </button>
          </div>
        </form>

        {/* Right: Avatar Preview & Upload */}
        <div className="border-border/40 lg:border-border/40 flex flex-col items-center justify-center border-t pt-8 lg:min-w-[280px] lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0">
          <div className="border-border/60 bg-muted/20 relative flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border">
            {avatarPreview ? (
              <img
                src={avatarPreview}
                alt={fullName || 'Avatar'}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-primary text-3xl font-bold">
                {fullName ? fullName.charAt(0).toUpperCase() : 'U'}
              </span>
            )}

            {uploadAvatarMutation.isPending && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 text-white">
                <Loader2 className="size-6 animate-spin text-white" />
                <span className="text-label mt-1 font-semibold">{uploadProgress}%</span>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpeg,.jpg,.png,.webp"
            className="hidden"
            onChange={handleImageChange}
          />

          <button
            type="button"
            disabled={uploadAvatarMutation.isPending}
            onClick={() => fileInputRef.current?.click()}
            className="border-border text-foreground-secondary shadow-xs hover:bg-muted/40 hover:text-foreground mt-4 rounded-lg border bg-white px-5 py-2 text-sm font-medium transition-colors disabled:opacity-50"
          >
            {uploadAvatarMutation.isPending ? t('info.avatarUploading') : t('info.selectImage')}
          </button>

          <p className="text-muted-foreground mt-3 whitespace-pre-line text-center text-xs leading-relaxed">
            {t('info.imageConstraint')}
          </p>
        </div>
      </div>
    </div>
  );
}
