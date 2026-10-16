import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enAuth from '@/lib/i18n/locales/en/auth.json';
import enHome from '@/lib/i18n/locales/en/home.json';
import enProduct from '@/lib/i18n/locales/en/product.json';
import viAuth from '@/lib/i18n/locales/vi/auth.json';
import viHome from '@/lib/i18n/locales/vi/home.json';
import viProduct from '@/lib/i18n/locales/vi/product.json';

export const defaultNS = 'auth';

export const resources = {
  vi: {
    auth: viAuth,
    home: viHome,
    product: viProduct,
  },
  en: {
    auth: enAuth,
    home: enHome,
    product: enProduct,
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
