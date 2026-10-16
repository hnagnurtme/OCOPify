export { AUTH_ENDPOINTS } from './endpoints';
export {
  ForgotPasswordModal,
  type ForgotPasswordModalProps,
} from './components/forgot-password-modal';
export { LoginForm } from './components/login-form';
export { RegisterForm, type RegisterFormProps } from './components/register-form';
export { RegisterFormHeader } from './components/register-form-header';
export { OtpModal, type OtpModalProps } from './components/otp-modal';
export { LoginPage } from './pages/login-page';
export { RegisterPage } from './pages/register-page';
export {
  useRegisterForm,
  type UseRegisterFormOptions,
  type UseRegisterFormReturn,
} from './hooks/use-register-form';

/*
 * Moved, not deleted: `useAbility` is now `@/lib/auth` and `CanAction` is now
 * `@/shared/ui`, because `shared/ui` may not import a feature (rule 04 §A4) and
 * a primitive has to be able to ask about permissions. `AbilityProvider` reads
 * the store, so it belongs to `entities/session`.
 *
 * These three lines keep existing imports working. Delete them once call sites
 * point at the new homes.
 */
export { AbilityProvider } from '@/entities/session';
export { useAbility } from '@/lib/auth';
export { CanAction, type CanActionProps } from '@/shared/ui';

export { useInitAuthSession } from './api/use-init-auth-session';
export { useLogin } from './api/use-login';
export { useRegister } from './api/use-register';
export { useVerifyEmail } from './api/use-verify-email';
export { useResendOtp } from './api/use-resend-otp';
export { useForgotPassword } from './api/use-forgot-password';
export { useResetPassword } from './api/use-reset-password';
export { useChangePassword } from './api/use-change-password';

export { createLoginSchema } from './schemas/login.schema';
export { createRegisterSchema, registerSchema, PHONE_REGEX } from './schemas/register.schema';
export {
  createForgotPasswordSchema,
  forgotPasswordSchema,
  createResetPasswordSchema,
  resetPasswordSchema,
  createChangePasswordSchema,
  changePasswordSchema,
  OTP_REGEX,
} from './schemas/forgot-password.schema';

export type {
  LoginDto,
  RegisterDto,
  VerifyEmailDto,
  ResendOtpDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ChangePasswordDto,
  AuthResponse,
  RegisterResponse,
  VerifyEmailResponse,
  ResendOtpResponse,
  ForgotPasswordResponse,
  ResetPasswordResponse,
  ChangePasswordResponse,
  LoginFormValues,
  RegisterFormValues,
  ForgotPasswordFormValues,
  ResetPasswordFormValues,
  ChangePasswordFormValues,
} from './types';
