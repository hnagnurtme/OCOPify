import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppButton } from '@/shared/ui/app-button';
import { AppTextInput } from '@/shared/ui/app-text-input';
import { COLORS, FONT_SIZE, SPACING } from '@/shared/ui/tokens';

export function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleRegister = () => {
    Alert.alert('Đăng ký', 'Chức năng đăng ký sẽ sớm được hỗ trợ.');
  };

  return (
    <View style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <ScrollView
          bounces={false}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.header,
              { height: 56 + insets.top, paddingTop: insets.top },
            ]}
          >
            <Image
              accessibilityLabel="OCOPify - Đặc sản và Nông sản Việt Nam"
              resizeMode="contain"
              source={require('../../../assets/images/logo.png')}
              style={styles.logo}
            />
            <Text style={styles.support}>Cần hỗ trợ?</Text>
          </View>

          <Image
            accessibilityLabel="Nông dân thu hoạch nông sản trên đồi chè"
            resizeMode="cover"
            source={require('../../../assets/images/banner.png')}
            style={styles.banner}
          />

          <View style={styles.form}>
            <Text style={styles.title}>Tạo tài khoản mới</Text>
            <Text style={styles.subtitle}>
              Đăng ký để trở thành đối tác OCOPify.
            </Text>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Họ tên</Text>
              <AppTextInput
                autoCapitalize="words"
                autoComplete="name"
                leftIcon={
                  <Ionicons
                    color={COLORS.placeholder}
                    name="person-outline"
                    size={20}
                  />
                }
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
                keyboardType="email-address"
                leftIcon={
                  <Ionicons
                    color={COLORS.placeholder}
                    name="mail-outline"
                    size={20}
                  />
                }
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
                leftIcon={
                  <Ionicons
                    color={COLORS.placeholder}
                    name="lock-closed-outline"
                    size={20}
                  />
                }
                onChangeText={setPassword}
                placeholder="Tạo mật khẩu"
                rightIcon={
                  <Pressable
                    accessibilityLabel={
                      showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'
                    }
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => setShowPassword((visible) => !visible)}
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
                leftIcon={
                  <Ionicons
                    color={COLORS.placeholder}
                    name="lock-closed-outline"
                    size={20}
                  />
                }
                onChangeText={setConfirmPassword}
                placeholder="Nhập lại mật khẩu"
                rightIcon={
                  <Pressable
                    accessibilityLabel={
                      showConfirmPassword
                        ? 'Ẩn mật khẩu xác nhận'
                        : 'Hiện mật khẩu xác nhận'
                    }
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() =>
                      setShowConfirmPassword((visible) => !visible)
                    }
                  >
                    <Ionicons
                      color={COLORS.placeholder}
                      name={
                        showConfirmPassword ? 'eye-off-outline' : 'eye-outline'
                      }
                      size={20}
                    />
                  </Pressable>
                }
                secureTextEntry={!showConfirmPassword}
                textContentType="newPassword"
                value={confirmPassword}
              />
            </View>

            <AppButton
              label="Đăng ký"
              onPress={handleRegister}
              rightIcon={
                <Ionicons
                  color={COLORS.background}
                  name="arrow-forward"
                  size={18}
                />
              }
              style={styles.submitButton}
            />

            <View style={styles.loginPrompt}>
              <Text style={styles.loginPromptText}>Đã có tài khoản? </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.back()}
              >
                <Text style={styles.loginLink}>Đăng nhập ngay</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Hotline: 1900 6868 (8:00 - 21:00)
            </Text>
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
    color: COLORS.text,
    fontSize: FONT_SIZE.md,
    fontWeight: '500',
  },
  banner: {
    height: 180,
    width: '100%',
  },
  form: {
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
    marginTop: SPACING.xs,
    minHeight: 50,
  },
  loginPrompt: {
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
