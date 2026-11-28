import { AntDesign, Ionicons } from '@expo/vector-icons';
import * as Google from 'expo-auth-session/providers/google';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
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

import { useSessionStore } from '@/entities/session';
import { activateAuthSession } from '@/features/auth/auth-session';
import { getSessionHome } from '@/navigation/session-routing';
import { ApiError } from '@/services/api-client';
import type { AuthSession } from '@/services/auth';
import { loginWithGoogleIdToken, loginWithPassword } from '@/services/auth';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { AppButton } from '@/shared/ui/app-button';
import { AppTextInput } from '@/shared/ui/app-text-input';
import { COLORS, FONT_SIZE, SPACING } from '@/shared/ui/tokens';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_WEB_CLIENT_ID =
  '935162047785-ila1a6mls6f6ejtaei6uadqt7kheqbig.apps.googleusercontent.com';
const GOOGLE_IOS_CLIENT_ID =
  '935162047785-4d5tqhkt98sd9e63t1l0gq9bmuvg3esg.apps.googleusercontent.com';

export function LoginScreen() {
  const { insets, viewportWidth, height } = useResponsiveLayout();
  const router = useRouter();
  const accessToken = useSessionStore((state) => state.accessToken);
  const user = useSessionStore((state) => state.user);
  const isHydrated = useSessionStore((state) => state.isHydrated);
  const [googleRequest, googleResponse, promptGoogleAuth] = Google.useIdTokenAuthRequest({
    clientId: GOOGLE_WEB_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
    selectAccount: true,
  });
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [formError, setFormError] = useState<string>();

  const isGoogleAvailable = Platform.OS === 'ios' || Platform.OS === 'web';

  useEffect(() => {
    if (isHydrated && accessToken) {
      router.replace(getSessionHome(accessToken, user?.role));
    }
  }, [accessToken, isHydrated, router, user?.role]);

  const completeLogin = useCallback(async (session: AuthSession) => {
    await activateAuthSession(session);
    setPassword('');
    // The session effect (or root guard for Vendor) selects the destination.
  }, []);

  useEffect(() => {
    if (!googleResponse) {
      return;
    }

    if (googleResponse.type !== 'success' && googleResponse.type !== 'error') {
      return;
    }

    let isMounted = true;
    const finishGoogleLogin = async () => {
      try {
        if (googleResponse.type === 'error') {
          throw new Error(
            googleResponse.error?.message ??
              'Đăng nhập bằng Google không thành công. Vui lòng thử lại.',
          );
        }

        const { id_token: idToken } = googleResponse.params;
        if (!idToken) {
          throw new Error('Google không trả về ID token. Vui lòng thử lại.');
        }

        const response = await loginWithGoogleIdToken(idToken);
        if (isMounted) {
          await completeLogin(response);
        }
      } catch (error: unknown) {
        if (isMounted) {
          setFormError(
            error instanceof ApiError && error.status === 404
              ? 'Backend hiện chưa cung cấp đăng nhập Google. Vui lòng dùng email và mật khẩu.'
              : error instanceof Error
                ? error.message
                : 'Đăng nhập bằng Google không thành công. Vui lòng thử lại.',
          );
        }
      } finally {
        if (isMounted) {
          setIsGoogleLoading(false);
          setIsLoading(false);
        }
      }
    };

    void finishGoogleLogin();
    return () => {
      isMounted = false;
    };
  }, [completeLogin, googleResponse]);

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    setIsGoogleLoading(true);
    setFormError(undefined);

    try {
      await promptGoogleAuth();
    } catch (error: unknown) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Đăng nhập bằng Google không thành công. Vui lòng thử lại.',
      );
      setIsGoogleLoading(false);
      setIsLoading(false);
    }
  };

  const handleLogin = () => {
    setFormError(undefined);
    setIsLoading(true);
    void loginWithPassword(identifier.trim(), password)
      .then(completeLogin)
      .catch((error: unknown) => {
        setFormError(
          error instanceof Error ? error.message : 'Đăng nhập không thành công. Vui lòng thử lại.',
        );
      })
      .finally(() => {
        setIsLoading(false);
      });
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
          {/* Header */}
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

          {/* Banner */}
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

          {/* Form container */}
          <View style={styles.form}>
            <Text style={styles.title}>Đăng nhập</Text>
            <Text style={styles.subtitle}>Chào mừng trở lại! Vui lòng đăng nhập để tiếp tục.</Text>

            {/* Field: Email */}
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Email</Text>
              <AppTextInput
                autoCapitalize="none"
                autoComplete="email"
                editable={!isLoading}
                keyboardType="email-address"
                leftIcon={<Ionicons color={COLORS.placeholder} name="call-outline" size={20} />}
                onChangeText={setIdentifier}
                placeholder="Nhập email"
                returnKeyType="next"
                textContentType="emailAddress"
                value={identifier}
              />
            </View>

            {/* Field: Password */}
            <View style={styles.field}>
              <View style={styles.passwordLabelRow}>
                <Text style={styles.fieldLabel}>Mật khẩu</Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={isLoading}
                  hitSlop={8}
                  onPress={() => {
                    router.push('/forgot-password');
                  }}
                >
                  <Text style={styles.forgotPassword}>Quên mật khẩu?</Text>
                </Pressable>
              </View>
              <AppTextInput
                autoCapitalize="none"
                autoComplete="current-password"
                editable={!isLoading}
                leftIcon={
                  <Ionicons color={COLORS.placeholder} name="lock-closed-outline" size={20} />
                }
                onChangeText={setPassword}
                placeholder="Nhập mật khẩu"
                rightIcon={
                  <Pressable
                    accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    accessibilityRole="button"
                    disabled={isLoading}
                    hitSlop={8}
                    onPress={() => {
                      setShowPassword((isVisible) => !isVisible);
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
                textContentType="password"
                value={password}
              />
            </View>

            {formError ? (
              <Text accessibilityRole="alert" style={styles.formError}>
                {formError}
              </Text>
            ) : null}

            {/* Submit Button */}
            <AppButton
              label="Đăng nhập"
              disabled={isLoading}
              loading={isLoading && !isGoogleLoading}
              onPress={handleLogin}
              rightIcon={<Ionicons color={COLORS.background} name="arrow-forward" size={18} />}
              style={styles.submitButton}
            />

            {/* Divider */}
            <View style={styles.separator}>
              <View style={styles.separatorLine} />
              <Text style={styles.separatorText}>HOẶC</Text>
              <View style={styles.separatorLine} />
            </View>

            {/* Google Sign In */}
            <AppButton
              label={
                isGoogleAvailable ? 'Đăng nhập bằng Google' : 'Google chưa khả dụng trên Android'
              }
              disabled={isLoading || !googleRequest || !isGoogleAvailable}
              loading={isGoogleLoading}
              leftIcon={<AntDesign color="#EA4335" name="google" size={18} />}
              onPress={handleGoogleLogin}
              style={styles.googleButton}
              variant="outline"
            />

            {/* Register prompt */}
            <View style={styles.registerPrompt}>
              <Text style={styles.registerPromptText}>Chưa có tài khoản? </Text>
              <Pressable
                accessibilityRole="button"
                disabled={isLoading}
                onPress={() => {
                  router.push('/register');
                }}
              >
                <Text style={styles.registerLink}>Đăng ký ngay</Text>
              </Pressable>
            </View>
          </View>

          {/* Footer hotline */}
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
    minHeight: 56,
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
    color: '#374151',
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
  passwordLabelRow: {
    flexWrap: 'wrap',
    gap: SPACING.sm,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  forgotPassword: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
  },
  formError: {
    color: COLORS.error,
    fontSize: FONT_SIZE.sm,
    marginBottom: SPACING.md,
  },
  submitButton: {
    marginTop: SPACING.xs,
    minHeight: 50,
  },
  separator: {
    alignItems: 'center',
    flexDirection: 'row',
    marginVertical: SPACING.xl,
  },
  separatorLine: {
    backgroundColor: COLORS.border,
    flex: 1,
    height: 1,
  },
  separatorText: {
    color: COLORS.placeholder,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
    marginHorizontal: SPACING.md,
  },
  googleButton: {
    minHeight: 50,
  },
  registerPrompt: {
    flexWrap: 'wrap',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: SPACING.xl,
  },
  registerPromptText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.md,
  },
  registerLink: {
    color: COLORS.primary,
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
