import type { paths } from '@repo/api-contract';

export const AUTH_ENDPOINTS = {
  LOGIN: '/api/v1/auth/login',
  OAUTH_EXCHANGE: '/api/v1/auth/oauth/exchange',
  REGISTER: '/api/v1/auth/register',
  VERIFY_EMAIL: '/api/v1/auth/verify-email',
  RESEND_OTP: '/api/v1/auth/resend-otp',
  FORGOT_PASSWORD: '/api/v1/auth/forgot-password',
  RESET_PASSWORD: '/api/v1/auth/reset-password',
  CHANGE_PASSWORD: '/api/v1/auth/change-password',
  SET_PASSWORD_REQUEST_OTP: '/api/v1/auth/set-password/request-otp',
  SET_PASSWORD: '/api/v1/auth/set-password',
  REFRESH: '/api/v1/auth/refresh',
  LOGOUT: '/api/v1/auth/logout',
  ME: '/api/v1/auth/me',
} as const satisfies Record<string, keyof paths>;
