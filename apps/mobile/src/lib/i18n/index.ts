import en from './locales/en/app.json';
import vi from './locales/vi/app.json';

export const SUPPORTED_LOCALES = ['en', 'vi'] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const resources = { en, vi } as const;

export type TranslationKey = FlatKey<typeof en>;

type FlatKey<T> = {
  [K in keyof T & string]: T[K] extends Record<string, unknown> ? `${K}.${FlatKey<T[K]>}` : K;
}[keyof T & string];

export function t(key: TranslationKey, locale: Locale = 'vi'): string {
  const parts = key.split('.');
  let value: unknown = resources[locale];
  for (const part of parts) {
    if (typeof value !== 'object' || value === null) return key;
    value = (value as Record<string, unknown>)[part];
  }
  return typeof value === 'string' ? value : key;
}
