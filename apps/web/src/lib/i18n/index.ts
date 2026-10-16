import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enAuth from '@/lib/i18n/locales/en/auth.json';
import enCommon from '@/lib/i18n/locales/en/common.json';
import enCompliance from '@/lib/i18n/locales/en/compliance.json';
import enHome from '@/lib/i18n/locales/en/home.json';
import enNav from '@/lib/i18n/locales/en/nav.json';
import enProduct from '@/lib/i18n/locales/en/product.json';
import enVendor from '@/lib/i18n/locales/en/vendor.json';
import enVendorCatalog from '@/lib/i18n/locales/en/vendorCatalog.json';
import enVendorOnboarding from '@/lib/i18n/locales/en/vendorOnboarding.json';
import viAuth from '@/lib/i18n/locales/vi/auth.json';
import viCommon from '@/lib/i18n/locales/vi/common.json';
import viCompliance from '@/lib/i18n/locales/vi/compliance.json';
import viHome from '@/lib/i18n/locales/vi/home.json';
import viNav from '@/lib/i18n/locales/vi/nav.json';
import viProduct from '@/lib/i18n/locales/vi/product.json';
import viVendor from '@/lib/i18n/locales/vi/vendor.json';
import viVendorCatalog from '@/lib/i18n/locales/vi/vendorCatalog.json';
import viVendorOnboarding from '@/lib/i18n/locales/vi/vendorOnboarding.json';

export const defaultNS = 'auth';

export const resources = {
  vi: {
    auth: viAuth,
    common: viCommon,
    compliance: viCompliance,
    home: viHome,
    nav: viNav,
    product: viProduct,
    vendor: viVendor,
    vendorCatalog: viVendorCatalog,
    vendorOnboarding: viVendorOnboarding,
  },
  en: {
    auth: enAuth,
    common: enCommon,
    compliance: enCompliance,
    home: enHome,
    nav: enNav,
    product: enProduct,
    vendor: enVendor,
    vendorCatalog: enVendorCatalog,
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
