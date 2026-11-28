import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';

import { useCartStore } from '@/entities/cart';
import { apiRequest } from '@/services/api-client';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { AppButton } from '@/shared/ui/app-button';
import { AppTextInput } from '@/shared/ui/app-text-input';
import { COLORS, FONT_SIZE, SPACING } from '@/shared/ui/tokens';

export function ForgotPasswordScreen() {
  const { insets, viewportWidth, height } = useResponsiveLayout();
  const router = useRouter();
  const showToast = useCartStore((state) => state.showToast);

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSendRecoveryCode = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@')) {
      showToast('Vui lòng nhập địa chỉ email hợp lệ.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      await apiRequest('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: { email: trimmedEmail },
      });
      setIsOtpSent(true);
      showToast('Đã gửi mã khôi phục mật khẩu tới email của bạn.', 'success');
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : 'Không thể gửi mã khôi phục mật khẩu.',
        'error',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!/^\d{6}$/.test(otp.trim())) {
      showToast('Mã OTP phải gồm đúng 6 chữ số.', 'error');
      return;
    }
    if (newPassword.length < 8) {
      showToast('Mật khẩu mới cần có ít nhất 8 ký tự.', 'error');
      return;
    }

    setIsLoading(true);
    try {
      await apiRequest('/api/v1/auth/reset-password', {
        method: 'POST',
        body: {
          email: email.trim(),
          otp: otp.trim(),
          newPassword,
        },
      });
      showToast('Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.', 'success');
      router.replace('/login');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Không thể đặt lại mật khẩu.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <ScrollView
          bounces={false}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, SPACING.lg) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.header, { minHeight: 56 + insets.top, paddingTop: insets.top }]}>
            <Image
              accessibilityLabel="OCOPify - Đặc sản và Nông sản Việt Nam"
              resizeMode="contain"
              // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
              source={require('../../../assets/images/logo.png') as ImageSourcePropType}
              style={styles.logo}
            />
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => {
                router.push('/support');
              }}
            >
              <Text style={styles.support}>Cần hỗ trợ?</Text>
            </Pressable>
          </View>

          <Image
            accessibilityLabel="Nông dân thu hoạch nông sản trên đồi chè"
            resizeMode="cover"
            // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
            source={require('../../../assets/images/banner.png') as ImageSourcePropType}
            style={[
              styles.banner,
              {
                height: Math.min(viewportWidth / 2.2, Math.max(110, Math.min(180, height * 0.22))),
              },
            ]}
          />

          <View style={styles.form}>
            <Text style={styles.title}>{isOtpSent ? 'Đặt lại mật khẩu' : 'Quên mật khẩu?'}</Text>
            <Text style={styles.subtitle}>
              {isOtpSent
                ? `Nhập mã OTP 6 chữ số đã gửi tới ${email.trim()} và mật khẩu mới.`
                : 'Nhập email đã đăng ký. Chúng tôi sẽ gửi mã khôi phục để bạn đặt lại mật khẩu.'}
            </Text>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Email</Text>
              <AppTextInput
                autoCapitalize="none"
                autoComplete="email"
                editable={!isLoading && !isOtpSent}
                keyboardType="email-address"
                leftIcon={<Ionicons color={COLORS.placeholder} name="mail-outline" size={20} />}
                onChangeText={setEmail}
                placeholder="Nhập email đã đăng ký"
                textContentType="emailAddress"
                value={email}
              />
            </View>

            {isOtpSent ? (
              <>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Mã xác thực OTP</Text>
                  <AppTextInput
                    editable={!isLoading}
                    keyboardType="number-pad"
                    leftIcon={<Ionicons color={COLORS.placeholder} name="key-outline" size={20} />}
                    maxLength={6}
                    onChangeText={setOtp}
                    placeholder="Nhập mã 6 chữ số"
                    value={otp}
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Mật khẩu mới</Text>
                  <AppTextInput
                    autoCapitalize="none"
                    editable={!isLoading}
                    leftIcon={
                      <Ionicons color={COLORS.placeholder} name="lock-closed-outline" size={20} />
                    }
                    onChangeText={setNewPassword}
                    placeholder="Tối thiểu 8 ký tự"
                    secureTextEntry
                    value={newPassword}
                  />
                </View>
              </>
            ) : null}

            <AppButton
              disabled={isLoading}
              label={isOtpSent ? 'Xác nhận đặt lại mật khẩu' : 'Gửi mã khôi phục'}
              loading={isLoading}
              onPress={() => void (isOtpSent ? handleResetPassword() : handleSendRecoveryCode())}
              style={styles.submitButton}
            />

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (router.canGoBack()) router.back();
                else router.replace('/login');
              }}
              style={styles.backButton}
            >
              <Ionicons color={COLORS.primary} name="arrow-back" size={18} />
              <Text style={styles.backButtonLabel}>Quay lại Đăng nhập</Text>
            </Pressable>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Hotline: 1900 6868 (8:00 - 21:00)</Text>
            <Text style={styles.footerLink}>hotro@ocopify.vn</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.background,
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  header: {
    alignItems: 'center',
    backgroundColor: COLORS.background,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
  },
  logo: {
    height: 40,
    width: 120,
  },
  support: {
    flexShrink: 1,
    textAlign: 'right',
    color: COLORS.text,
    fontSize: FONT_SIZE.md,
    fontWeight: '500',
  },
  banner: {
    height: 180,
    width: '100%',
  },
  form: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    flex: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xl,
  },
  title: {
    color: COLORS.text,
    fontSize: FONT_SIZE.xxxl,
    fontWeight: '700',
    marginBottom: 6,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.md,
    lineHeight: 20,
    marginBottom: SPACING.xl,
  },
  field: {
    marginBottom: SPACING.lg,
  },
  fieldLabel: {
    color: COLORS.text,
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
    marginBottom: SPACING.xs,
  },
  submitButton: {
    minHeight: 50,
  },
  backButton: {
    alignItems: 'center',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xl,
    padding: SPACING.sm,
  },
  backButtonLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    marginTop: SPACING.xxl,
    paddingVertical: SPACING.lg,
  },
  footerText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  footerLink: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    marginTop: 4,
  },
});
