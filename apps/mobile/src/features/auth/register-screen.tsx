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

import { activateAuthSession } from '@/features/auth/auth-session';
import { loginWithPassword, registerWithPassword, verifyEmail } from '@/services/auth';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { AppButton } from '@/shared/ui/app-button';
import { AppTextInput } from '@/shared/ui/app-text-input';
import { COLORS, FONT_SIZE, SPACING } from '@/shared/ui/tokens';

export function RegisterScreen() {
  const { insets, viewportWidth, height } = useResponsiveLayout();
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [otp, setOtp] = useState('');
  const [isAwaitingVerification, setIsAwaitingVerification] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState<string>();

  const returnAfterLogin = () => {
    setPassword('');
    setConfirmPassword('');
    setOtp('');
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/home');
    }
  };

  const handleRegister = async () => {
    setFormError(undefined);
    if (fullName.trim().length < 2) {
      setFormError('Họ tên cần có ít nhất 2 ký tự.');
      return;
    }
    if (password.length < 8) {
      setFormError('Mật khẩu cần có ít nhất 8 ký tự.');
      return;
    }
    if (confirmPassword !== password) {
      setFormError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (!agreeTerms) {
      setFormError('Vui lòng đồng ý với Điều khoản sử dụng và Chính sách bảo mật.');
      return;
    }

    setIsLoading(true);
    try {
      const challenge = await registerWithPassword({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
      });
      setEmail(challenge.email);
      setIsAwaitingVerification(true);
    } catch (error: unknown) {
      setFormError(
        error instanceof Error ? error.message : 'Đăng ký không thành công. Vui lòng thử lại.',
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyAndLogin = async () => {
    setFormError(undefined);
    if (!isEmailVerified && !/^\d{6}$/.test(otp)) {
      setFormError('Mã xác minh phải gồm đúng 6 chữ số.');
      return;
    }

    setIsLoading(true);
    try {
      if (!isEmailVerified) {
        await verifyEmail(email.trim(), otp);
        setIsEmailVerified(true);
      }

      const session = await loginWithPassword(email.trim(), password);
      await activateAuthSession(session);
      returnAfterLogin();
    } catch (error: unknown) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Xác minh tài khoản không thành công. Vui lòng thử lại.',
      );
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
              disabled={isLoading}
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
            {isAwaitingVerification ? (
              <>
                <Text style={styles.title}>Xác minh email</Text>
                <Text style={styles.subtitle}>Nhập mã 6 chữ số đã gửi tới {email}.</Text>

                {isEmailVerified ? (
                  <Text style={[styles.verificationMessage, { color: COLORS.primary }]}>
                    Email đã xác minh. Đang đăng nhập vào tài khoản của bạn.
                  </Text>
                ) : (
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Mã xác minh</Text>
                    <AppTextInput
                      accessibilityLabel="Mã xác minh email"
                      autoComplete="one-time-code"
                      editable={!isLoading}
                      keyboardType="number-pad"
                      maxLength={6}
                      onChangeText={setOtp}
                      placeholder="Nhập mã 6 chữ số"
                      value={otp}
                    />
                  </View>
                )}

                {formError ? (
                  <Text accessibilityRole="alert" style={styles.formError}>
                    {formError}
                  </Text>
                ) : null}

                <AppButton
                  label={isEmailVerified ? 'Thử đăng nhập lại' : 'Xác minh và đăng nhập'}
                  disabled={isLoading}
                  loading={isLoading}
                  onPress={handleVerifyAndLogin}
                  rightIcon={<Ionicons color={COLORS.background} name="arrow-forward" size={18} />}
                  style={styles.submitButton}
                />
              </>
            ) : (
              <>
                <Text style={styles.title}>Tạo tài khoản mới</Text>
                <Text style={styles.subtitle}>Đăng ký để trở thành đối tác OCOPify.</Text>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Họ tên</Text>
                  <AppTextInput
                    autoCapitalize="words"
                    autoComplete="name"
                    editable={!isLoading}
                    leftIcon={
                      <Ionicons color={COLORS.placeholder} name="person-outline" size={20} />
                    }
                    maxLength={100}
                    onChangeText={setFullName}
                    placeholder="Nhập họ và tên"
                    textContentType="name"
                    value={fullName}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Email</Text>
                  <AppTextInput
                    autoCapitalize="none"
                    autoComplete="email"
                    editable={!isLoading}
                    keyboardType="email-address"
                    leftIcon={<Ionicons color={COLORS.placeholder} name="mail-outline" size={20} />}
                    onChangeText={setEmail}
                    placeholder="Nhập email"
                    textContentType="emailAddress"
                    value={email}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Mật khẩu</Text>
                  <AppTextInput
                    autoCapitalize="none"
                    autoComplete="new-password"
                    editable={!isLoading}
                    leftIcon={
                      <Ionicons color={COLORS.placeholder} name="lock-closed-outline" size={20} />
                    }
                    maxLength={256}
                    onChangeText={setPassword}
                    placeholder="Tạo mật khẩu"
                    rightIcon={
                      <Pressable
                        accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        accessibilityRole="button"
                        disabled={isLoading}
                        hitSlop={8}
                        onPress={() => {
                          setShowPassword((visible) => !visible);
                        }}
                      >
                        <Ionicons
                          color={COLORS.placeholder}
                          name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                        />
                      </Pressable>
                    }
                    secureTextEntry={!showPassword}
                    textContentType="newPassword"
                    value={password}
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Xác nhận mật khẩu</Text>
                  <AppTextInput
                    autoCapitalize="none"
                    autoComplete="new-password"
                    editable={!isLoading}
                    leftIcon={
                      <Ionicons color={COLORS.placeholder} name="lock-closed-outline" size={20} />
                    }
                    maxLength={256}
                    onChangeText={setConfirmPassword}
                    placeholder="Nhập lại mật khẩu"
                    rightIcon={
                      <Pressable
                        accessibilityLabel={
                          showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'
                        }
                        accessibilityRole="button"
                        disabled={isLoading}
                        hitSlop={8}
                        onPress={() => {
                          setShowConfirmPassword((visible) => !visible);
                        }}
                      >
                        <Ionicons
                          color={COLORS.placeholder}
                          name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                        />
                      </Pressable>
                    }
                    secureTextEntry={!showConfirmPassword}
                    textContentType="newPassword"
                    value={confirmPassword}
                  />
                </View>

                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: agreeTerms, disabled: isLoading }}
                  disabled={isLoading}
                  onPress={() => {
                    setAgreeTerms((accepted) => !accepted);
                  }}
                  style={styles.termsRow}
                >
                  <Ionicons
                    color={agreeTerms ? COLORS.primary : COLORS.placeholder}
                    name={agreeTerms ? 'checkbox' : 'square-outline'}
                    size={20}
                  />
                  <Text style={styles.termsText}>
                    Tôi đồng ý với Điều khoản sử dụng và Chính sách bảo mật.
                  </Text>
                </Pressable>

                {formError ? (
                  <Text accessibilityRole="alert" style={styles.formError}>
                    {formError}
                  </Text>
                ) : null}

                <AppButton
                  label="Đăng ký"
                  disabled={isLoading}
                  loading={isLoading}
                  onPress={handleRegister}
                  rightIcon={<Ionicons color={COLORS.background} name="arrow-forward" size={18} />}
                  style={styles.submitButton}
                />

                <View style={styles.loginPrompt}>
                  <Text style={styles.loginPromptText}>Đã có tài khoản? </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={isLoading}
                    onPress={() => {
                      router.back();
                    }}
                  >
                    <Text style={styles.loginLink}>Đăng nhập ngay</Text>
                  </Pressable>
                </View>
              </>
            )}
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
  termsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
    minHeight: 44,
  },
  termsText: {
    color: COLORS.textMuted,
    flex: 1,
    fontSize: FONT_SIZE.sm,
  },
  formError: {
    color: COLORS.error,
    fontSize: FONT_SIZE.sm,
    marginBottom: SPACING.md,
  },
  verificationMessage: {
    fontSize: FONT_SIZE.md,
    marginBottom: SPACING.lg,
  },
  submitButton: {
    marginTop: SPACING.xs,
    minHeight: 50,
  },
  loginPrompt: {
    flexWrap: 'wrap',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: SPACING.xl,
  },
  loginPromptText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.md,
  },
  loginLink: {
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
