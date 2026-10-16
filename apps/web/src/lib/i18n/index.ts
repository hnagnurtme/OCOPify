import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enAuth from '@/lib/i18n/locales/en/auth.json';
import enCart from '@/lib/i18n/locales/en/cart.json';
import enCommon from '@/lib/i18n/locales/en/common.json';
import enCompliance from '@/lib/i18n/locales/en/compliance.json';
import enHome from '@/lib/i18n/locales/en/home.json';
import enNav from '@/lib/i18n/locales/en/nav.json';
import enProduct from '@/lib/i18n/locales/en/product.json';
import enVendor from '@/lib/i18n/locales/en/vendor.json';
import enVendorOnboarding from '@/lib/i18n/locales/en/vendorOnboarding.json';
import viAuth from '@/lib/i18n/locales/vi/auth.json';
import viCart from '@/lib/i18n/locales/vi/cart.json';
import viCommon from '@/lib/i18n/locales/vi/common.json';
import viCompliance from '@/lib/i18n/locales/vi/compliance.json';
import viHome from '@/lib/i18n/locales/vi/home.json';
import viNav from '@/lib/i18n/locales/vi/nav.json';
import viProduct from '@/lib/i18n/locales/vi/product.json';
import viVendor from '@/lib/i18n/locales/vi/vendor.json';
import viVendorOnboarding from '@/lib/i18n/locales/vi/vendorOnboarding.json';

export const defaultNS = 'auth';

export const resources = {
  vi: {
    auth: viAuth,
    cart: viCart,
    common: viCommon,
    compliance: viCompliance,
    home: viHome,
    nav: viNav,
    product: viProduct,
    vendor: viVendor,
    vendorOnboarding: viVendorOnboarding,
  },
  en: {
    auth: enAuth,
    cart: enCart,
    common: enCommon,
    compliance: enCompliance,
    home: enHome,
    nav: enNav,
    product: enProduct,
    vendor: enVendor,
    vendorOnboarding: enVendorOnboarding,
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
