import { createZodDto } from 'nestjs-zod/dto';
import { z } from 'zod';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 256;
const MAX_REDIRECT_PATH_LENGTH = 256;
const MAX_APP_REDIRECT_URI_LENGTH = 512;

export const googleOAuthStartQuerySchema = z.object({
  redirectTo: z.string().max(MAX_REDIRECT_PATH_LENGTH).optional(),
  /** Native app deep link that receives the exchange code instead of the SPA. */
  appRedirectUri: z.string().max(MAX_APP_REDIRECT_URI_LENGTH).optional(),
});

export class GoogleOAuthStartQueryDto extends createZodDto(googleOAuthStartQuerySchema) {}

export const googleOAuthCallbackQuerySchema = z.object({
  code: z.string().min(1).max(2048).optional(),
  state: z.string().min(1).max(512).optional(),
  error: z.string().min(1).max(256).optional(),
});

export class GoogleOAuthCallbackQueryDto extends createZodDto(googleOAuthCallbackQuerySchema) {}

export const oauthExchangeSchema = z
  .object({
    code: z.string().min(16).max(512),
  })
  .strict();

export class OAuthExchangeDto extends createZodDto(oauthExchangeSchema) {}

export const setPasswordSchema = z
  .object({
    otp: z
      .string()
      .length(6, 'Mã OTP gồm 6 chữ số')
      .regex(/^\d{6}$/, 'Mã OTP chỉ bao gồm chữ số'),
    newPassword: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `Mật khẩu mới phải có ít nhất ${String(MIN_PASSWORD_LENGTH)} ký tự`)
      .max(MAX_PASSWORD_LENGTH),
  })
  .strict();

export class SetPasswordDto extends createZodDto(setPasswordSchema) {}
