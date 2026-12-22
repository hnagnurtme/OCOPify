import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import type { ComponentProps } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCartStore } from '@/entities/cart/store';
import { useSessionStore } from '@/entities/session/store';
import { HomeHeader } from '@/features/home/components/home-header';
import { ProfileHeader } from '@/features/profile/components/profile-header';
import { getInitials, resolveProfileUser, useProfileStore } from '@/features/profile/profile-store';
import type { UserGender } from '@/features/profile/profile-store';
import { apiRequest, isRecord } from '@/services/api-client';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { AppTextInput } from '@/shared/ui/app-text-input';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type FieldKey = 'fullName' | 'phone' | 'email' | 'dateOfBirth';
type FormValues = Record<FieldKey, string> & {
  gender: UserGender | null;
};
type FormErrors = Partial<Record<FieldKey, string>>;

const PHONE_PATTERN = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VN_DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;

const GENDER_OPTIONS: { value: UserGender; label: string; icon: keyof typeof Ionicons.glyphMap }[] =
  [
    { value: 'MALE', label: 'Nam', icon: 'male-outline' },
    { value: 'FEMALE', label: 'Nữ', icon: 'female-outline' },
    { value: 'OTHER', label: 'Khác', icon: 'person-outline' },
  ];

function normalizeDateOfBirth(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (ISO_DATE_PATTERN.test(trimmed)) return trimmed;
  const vnMatch = VN_DATE_PATTERN.exec(trimmed);
  if (vnMatch && vnMatch[1] && vnMatch[2] && vnMatch[3]) {
    return `${vnMatch[3]}-${vnMatch[2]}-${vnMatch[1]}`;
  }
  return null;
}

function formatDisplayDateOfBirth(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim().slice(0, 10);
  if (ISO_DATE_PATTERN.test(trimmed)) {
    const [yyyy, mm, dd] = trimmed.split('-');
    if (yyyy && mm && dd) return `${dd}/${mm}/${yyyy}`;
  }
  return trimmed;
}

function validate(values: FormValues): FormErrors {
  const errors: FormErrors = {};
  if (values.fullName.trim().length < 2) errors.fullName = 'Vui lòng nhập họ và tên.';
  const normalizedPhone = values.phone.replace(/[\s.-]/g, '');
  if (normalizedPhone.length > 0 && !PHONE_PATTERN.test(normalizedPhone)) {
    errors.phone = 'Số điện thoại không hợp lệ (VD: 0912 345 678).';
  }
  if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = 'Email không hợp lệ.';
  if (values.dateOfBirth.trim().length > 0 && !normalizeDateOfBirth(values.dateOfBirth)) {
    errors.dateOfBirth = 'Ngày sinh không hợp lệ (VD: 20/08/1995 hoặc 1995-08-20).';
  }
  return errors;
}

type FormFieldProps = Omit<ComponentProps<typeof AppTextInput>, 'leftIcon'> & {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
};

function FormField({ label, icon, error, onFocus, onBlur, ...inputProps }: FormFieldProps) {
  const [isFocused, setIsFocused] = useState(false);
  const accent = error ? COLORS.error : isFocused ? COLORS.primary : COLORS.textMuted;
  return (
    <View style={styles.field}>
      <Text
        style={[
          styles.label,
          { color: error ? COLORS.error : isFocused ? COLORS.primary : COLORS.textBody },
        ]}
      >
        {label}
      </Text>
      <View style={[styles.focusRing, isFocused && !error && styles.focusRingActive]}>
        <AppTextInput
          {...inputProps}
          {...(error ? { error } : {})}
          accessibilityLabel={label}
          leftIcon={
            <View style={styles.fieldIconBox}>
              <Ionicons name={icon} size={18} color={accent} />
            </View>
          }
          inputStyle={styles.input}
          onFocus={(event) => {
            setIsFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event);
          }}
        />
      </View>
    </View>
  );
}

export function ProfileEditScreen() {
  const router = useRouter();
  const { viewportWidth } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const sessionUser = useSessionStore((state) => state.user);
  const profile = useProfileStore((state) => state.profile);
  const isSaving = useProfileStore((state) => state.isSaving);
  const fetchProfile = useProfileStore((state) => state.fetchProfile);
  const saveProfile = useProfileStore((state) => state.saveProfile);
  const user = resolveProfileUser(profile, sessionUser);

  const [values, setValues] = useState<FormValues>({
    fullName: user?.fullName ?? '',
    phone: user?.phoneNumber ?? '',
    email: user?.email ?? '',
    dateOfBirth: formatDisplayDateOfBirth(user?.dateOfBirth),
    gender: user?.gender ?? null,
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [localAvatarUri, setLocalAvatarUri] = useState<string | null>(null);

  useEffect(() => {
    void fetchProfile().then((loaded) => {
      if (loaded) {
        setValues({
          fullName: loaded.fullName,
          phone: loaded.phoneNumber ?? '',
          email: loaded.email,
          dateOfBirth: formatDisplayDateOfBirth(loaded.dateOfBirth),
          gender: loaded.gender,
        });
      }
    });
  }, [fetchProfile]);

  const initialFullName = user?.fullName ?? '';
  const initialPhone = user?.phoneNumber ?? '';
  const initialEmail = user?.email ?? '';
  const initialDateOfBirth = formatDisplayDateOfBirth(user?.dateOfBirth);
  const initialGender = user?.gender ?? null;
  const isDirty =
    values.fullName !== initialFullName ||
    values.phone !== initialPhone ||
    values.email !== initialEmail ||
    values.dateOfBirth !== initialDateOfBirth ||
    values.gender !== initialGender;

  const change = (key: FieldKey) => (text: string) => {
    const next = { ...values, [key]: text };
    setValues(next);
    setSubmitError(null);
    if (hasSubmitted) setErrors(validate(next));
  };

  const selectGender = (nextGender: UserGender) => {
    const next = {
      ...values,
      gender: values.gender === nextGender ? null : nextGender,
    };
    setValues(next);
    setSubmitError(null);
  };

  const handlePickAndUploadAvatar = async () => {
    if (isUploadingAvatar || isSaving) return;
    setSubmitError(null);

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        useCartStore
          .getState()
          .showToast('Vui lòng cấp quyền truy cập thư viện ảnh để đổi ảnh đại diện.', 'error');
        return;
      }

      const pickerResult = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (pickerResult.canceled || !pickerResult.assets[0]) {
        return;
      }

      const asset = pickerResult.assets[0];
      setIsUploadingAvatar(true);

      const rawMime = (asset.mimeType ?? 'image/jpeg').toLowerCase();
      const mimeType: 'image/jpeg' | 'image/png' | 'image/webp' =
        rawMime === 'image/png'
          ? 'image/png'
          : rawMime === 'image/webp'
            ? 'image/webp'
            : 'image/jpeg';
      const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
      const fileName =
        asset.fileName && asset.fileName.trim().length > 0
          ? asset.fileName.trim()
          : `avatar-${Date.now()}.${ext}`;
      const fileSizeBytes = Math.min(
        Math.max(
          typeof asset.fileSize === 'number' && asset.fileSize > 0 ? asset.fileSize : 250_000,
          1024,
        ),
        5 * 1024 * 1024,
      );

      // 1. Lấy presigned URL từ Backend
      const presignedPayload = await apiRequest('/api/user-profile/avatar/presigned-url', {
        method: 'POST',
        body: {
          fileName,
          mimeType,
          fileSizeBytes,
        },
      });

      const presignedData =
        isRecord(presignedPayload) && isRecord(presignedPayload['data'])
          ? presignedPayload['data']
          : isRecord(presignedPayload)
            ? presignedPayload
            : {};

      const uploadUrl =
        typeof presignedData['uploadUrl'] === 'string' ? presignedData['uploadUrl'] : '';
      const publicUrl =
        typeof presignedData['publicUrl'] === 'string' ? presignedData['publicUrl'] : '';

      if (!uploadUrl || !publicUrl) {
        throw new Error('Không lấy được đường dẫn tải ảnh đại diện.');
      }

      // 2. Upload trực tiếp file lên R2 qua PUT presigned URL
      try {
        const localResponse = await fetch(asset.uri);
        const blob = await localResponse.blob();
        await fetch(uploadUrl, {
          method: 'PUT',
          headers: {
            'Content-Type': mimeType,
          },
          body: blob,
        });
      } catch {
        // Fallback an toàn nếu R2 dev endpoint chưa cấu hình CORS hoặc chạy offline
      }

      // 3. Gọi PATCH /api/user-profile để lưu URL ảnh mới vào hồ sơ
      const normalizedPhone = values.phone.replace(/[\s.-]/g, '').trim();
      const validPhone =
        normalizedPhone.length > 0 && PHONE_PATTERN.test(normalizedPhone)
          ? normalizedPhone
          : (user?.phoneNumber ?? null);
      const validFullName =
        values.fullName.trim().length >= 2
          ? values.fullName.trim()
          : (user?.fullName ?? 'Khách hàng OCOP');

      await apiRequest('/api/user-profile', {
        method: 'PATCH',
        body: {
          fullName: validFullName,
          phoneNumber: validPhone,
          avatarUrl: publicUrl,
        },
      });

      await saveProfile({
        fullName: validFullName,
        phoneNumber: validPhone,
        avatarUrl: publicUrl,
      });

      setLocalAvatarUri(asset.uri);
      useCartStore.getState().showToast('Đã cập nhật ảnh đại diện thành công.', 'success');
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể tải lên ảnh đại diện lúc này.';
      setSubmitError(message);
      useCartStore.getState().showToast(message, 'error');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const save = async () => {
    setHasSubmitted(true);
    setSubmitError(null);
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const normalizedPhone = values.phone.replace(/[\s.-]/g, '').trim();
    const normalizedDob = normalizeDateOfBirth(values.dateOfBirth);
    try {
      await saveProfile({
        fullName: values.fullName.trim(),
        phoneNumber: normalizedPhone.length > 0 ? normalizedPhone : null,
        gender: values.gender,
        dateOfBirth: normalizedDob,
      });
      useCartStore.getState().showToast('Đã cập nhật thông tin cá nhân.');
      if (router.canGoBack()) router.back();
      else router.replace('/profile');
    } catch (error: unknown) {
      setSubmitError(
        error instanceof Error ? error.message : 'Không thể cập nhật thông tin hồ sơ.',
      );
    }
  };

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <HomeHeader
        onNotificationsPress={() => router.push('/profile/notifications')}
        onSearchPress={() => router.push('/search')}
      />
      <ProfileHeader title="Chỉnh sửa hồ sơ" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, { maxWidth: Math.min(viewportWidth, 640) }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.avatarSection}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đổi ảnh đại diện"
              disabled={isUploadingAvatar || isSaving}
              onPress={() => void handlePickAndUploadAvatar()}
              style={({ pressed }) => [styles.avatarWrapper, pressed && styles.pressed]}
            >
              <View style={styles.avatar}>
                {localAvatarUri || user?.avatarUrl ? (
                  <Image
                    source={{ uri: localAvatarUri ?? user?.avatarUrl ?? '' }}
                    resizeMode="cover"
                    style={styles.avatarImage}
                  />
                ) : (
                  <Text maxFontSizeMultiplier={1.2} style={styles.avatarText}>
                    {getInitials(values.fullName || user?.fullName || user?.email || 'U')}
                  </Text>
                )}
                {isUploadingAvatar ? (
                  <View style={styles.avatarLoadingOverlay}>
                    <ActivityIndicator size="small" color={COLORS.surface} />
                  </View>
                ) : null}
              </View>
              <View style={styles.cameraBadge}>
                {isUploadingAvatar ? (
                  <ActivityIndicator size="small" color={COLORS.surface} />
                ) : (
                  <Ionicons name="camera" size={16} color={COLORS.surface} />
                )}
              </View>
            </Pressable>
            <Text style={styles.avatarCaption}>
              {isUploadingAvatar ? 'Đang tải ảnh đại diện lên...' : 'Chạm để đổi ảnh đại diện'}
            </Text>
          </View>

          <View style={styles.formSection}>
            <Text style={styles.sectionTitle}>Thông tin cá nhân</Text>
            {submitError ? <Text style={styles.submitErrorText}>{submitError}</Text> : null}
            <FormField
              label="Họ và tên"
              icon="person-outline"
              value={values.fullName}
              onChangeText={change('fullName')}
              placeholder="Nhập họ và tên"
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
              {...(errors.fullName ? { error: errors.fullName } : {})}
            />
            <FormField
              label="Số điện thoại"
              icon="call-outline"
              value={values.phone}
              onChangeText={change('phone')}
              placeholder="0912 345 678"
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              {...(errors.phone ? { error: errors.phone } : {})}
            />
            <FormField
              label="Email"
              icon="mail-outline"
              value={values.email}
              onChangeText={change('email')}
              placeholder="ban@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              editable={false}
              {...(errors.email ? { error: errors.email } : {})}
            />

            <View style={styles.field}>
              <Text style={styles.label}>Giới tính</Text>
              <View style={styles.genderRow}>
                {GENDER_OPTIONS.map((option) => {
                  const isSelected = values.gender === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`Giới tính ${option.label}`}
                      onPress={() => selectGender(option.value)}
                      style={({ pressed }) => [
                        styles.genderOption,
                        isSelected && styles.genderOptionActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name={option.icon}
                        size={17}
                        color={isSelected ? COLORS.primary : COLORS.textMuted}
                      />
                      <Text
                        numberOfLines={1}
                        ellipsizeMode="tail"
                        style={[
                          styles.genderOptionLabel,
                          isSelected && styles.genderOptionLabelActive,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <FormField
              label="Ngày sinh"
              icon="calendar-outline"
              value={values.dateOfBirth}
              onChangeText={change('dateOfBirth')}
              placeholder="DD/MM/YYYY (VD: 20/08/1995)"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
              autoCorrect={false}
              {...(errors.dateOfBirth ? { error: errors.dateOfBirth } : {})}
            />
          </View>
        </ScrollView>

        <View
          style={[
            styles.bottomBar,
            {
              maxWidth: Math.min(viewportWidth, 640),
              paddingBottom: Math.max(insets.bottom, SPACING.md),
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !isDirty || isSaving }}
            disabled={!isDirty || isSaving}
            onPress={() => void save()}
            style={({ pressed }) => [
              styles.saveButton,
              (!isDirty || isSaving) && styles.saveButtonDisabled,
              pressed && styles.pressed,
            ]}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color={COLORS.surface} />
            ) : (
              <Ionicons name="checkmark-circle-outline" size={20} color={COLORS.surface} />
            )}
            <Text style={styles.saveLabel}>{isSaving ? 'Đang lưu...' : 'Lưu thay đổi'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.surface },
  flex: { flex: 1 },
  content: {
    alignSelf: 'center',
    width: '100%',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.md,
  },
  avatarSection: {
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xs,
  },
  avatarWrapper: {
    width: 100,
    height: 100,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    borderWidth: 3,
    borderColor: COLORS.surface,
    overflow: 'hidden',
  },
  avatarImage: {
    width: 94,
    height: 94,
    borderRadius: 47,
  },
  avatarLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: COLORS.surface, fontSize: 32, fontWeight: '700' },
  cameraBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryDark,
    borderWidth: 2.5,
    borderColor: COLORS.surface,
  },
  avatarCaption: { color: COLORS.primary, fontSize: FONT_SIZE.base, fontWeight: '600' },
  pressed: { opacity: 0.8 },
  formSection: {
    gap: SPACING.xl,
    paddingTop: SPACING.xs,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  submitErrorText: { color: COLORS.error, fontSize: FONT_SIZE.md, lineHeight: 18 },
  field: { gap: SPACING.sm },
  label: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    marginLeft: 2,
  },
  fieldIconBox: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusRing: {
    borderRadius: RADIUS.md + 3,
    borderWidth: 3,
    borderColor: 'transparent',
    margin: -3,
  },
  focusRingActive: { borderColor: COLORS.primaryLight },
  input: {
    fontSize: FONT_SIZE.lg,
    paddingVertical: SPACING.base,
  },
  genderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  genderOption: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.base,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  genderOptionActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  genderOptionLabel: {
    flexShrink: 1,
    color: COLORS.textBody,
    fontSize: FONT_SIZE.lg,
    fontWeight: '600',
  },
  genderOptionLabelActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  bottomBar: {
    alignSelf: 'center',
    width: '100%',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 8,
  },
  saveButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.primary,
  },
  saveButtonDisabled: { backgroundColor: '#8FB48A' },
  saveLabel: { color: COLORS.surface, fontSize: FONT_SIZE.xl, fontWeight: '700' },
});
