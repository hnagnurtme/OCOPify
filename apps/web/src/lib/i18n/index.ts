import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enAuth from '@/lib/i18n/locales/en/auth.json';
import viAuth from '@/lib/i18n/locales/vi/auth.json';

export const defaultNS = 'auth';

export const resources = {
  vi: {
    auth: viAuth,
  },
  en: {
    auth: enAuth,
  },
} as const;

void i18n.use(initReactI18next).init({
  resources,
  lng: 'vi',
  fallbackLng: 'vi',
  defaultNS,
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
