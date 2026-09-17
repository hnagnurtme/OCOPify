import { z } from 'zod';

export function createLoginSchema(t: (key: string) => string): z.ZodObject<{
  email: z.ZodString;
  password: z.ZodString;
  rememberMe: z.ZodBoolean;
}> {
  return z.object({
    email: z.string().min(1, t('validation.emailRequired')).email(t('validation.emailInvalid')),
    password: z.string().min(8, t('validation.passwordMinLength')),
    rememberMe: z.boolean(),
  });
}
