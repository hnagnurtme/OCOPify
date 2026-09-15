import type { components } from '@repo/api-contract';
import type { TFunction } from 'i18next';
import { z } from 'zod';

export type LoginDto = components['schemas']['LoginDto'];

export function createLoginSchema(t: TFunction) {
  return z.object({
    email: z
      .string()
      .min(1, t('validation.identityRequired'))
      .refine((val) => {
        const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
        const isPhoneOrTax = /^[0-9]{9,15}$/.test(val);
        return isEmail || isPhoneOrTax;
      }, t('validation.identityInvalid')),
    password: z.string().min(1, t('validation.passwordRequired')),
    rememberMe: z.boolean().optional(),
    role: z.enum(['CUSTOMER', 'VENDOR']).optional(),
  });
}

export type LoginFormValues = z.infer<ReturnType<typeof createLoginSchema>>;
