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
export { OAuthCallbackPage } from './pages/oauth-callback-page';
export { RegisterPage } from './pages/register-page';
export {
  useRegisterForm,
  type UseRegisterFormOptions,
  type UseRegisterFormReturn,
} from './hooks/use-register-form';

/*
 * `AbilityProvider`, `useAbility` and `CanAction` are not re-exported here any
 * more. They live where the dependency direction allows them to: the provider
 * reads the store, so `@/entities/session`; the hook is a plain context, so
 * `@/lib/auth`; and `CanAction` has to be a primitive, because `shared/ui` may
 * not import a feature (rule 04 §A4) and a primitive still has to ask about
 * permissions. The compatibility lines are gone now that every call site points
 * at the real home — keeping them would have let the next import take the wrong
 * one and drag `features/auth` into the primitive layer again.
 */

export { useInitAuthSession } from './api/use-init-auth-session';
export { useLogin } from './api/use-login';
export { useOAuthExchange } from './api/use-oauth-exchange';
export { useRegister } from './api/use-register';
export { useVerifyEmail } from './api/use-verify-email';
export { useResendOtp } from './api/use-resend-otp';
export { useForgotPassword } from './api/use-forgot-password';
export { useResetPassword } from './api/use-reset-password';
export { useChangePassword } from './api/use-change-password';
export { useRequestSetPasswordOtp, useSetPassword } from './api/use-set-password';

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
  OAuthExchangeDto,
  SetPasswordDto,
  AuthResponse,
  OAuthExchangeResponse,
  RequestSetPasswordOtpResponse,
  SetPasswordResponse,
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
