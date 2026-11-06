import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enAdminDashboard from '@/lib/i18n/locales/en/adminDashboard.json';
import enAdminOperations from '@/lib/i18n/locales/en/adminOperations.json';
import enAdminProducts from '@/lib/i18n/locales/en/adminProducts.json';
import enAdminPromotions from '@/lib/i18n/locales/en/adminPromotions.json';
import enAdminReviews from '@/lib/i18n/locales/en/adminReviews.json';
import enAdminStorefront from '@/lib/i18n/locales/en/adminStorefront.json';
import enAdminUsers from '@/lib/i18n/locales/en/adminUsers.json';
import enAdminVendors from '@/lib/i18n/locales/en/adminVendors.json';
import enAiAssistant from '@/lib/i18n/locales/en/aiAssistant.json';
import enAuth from '@/lib/i18n/locales/en/auth.json';
import enCart from '@/lib/i18n/locales/en/cart.json';
import enCommon from '@/lib/i18n/locales/en/common.json';
import enCompliance from '@/lib/i18n/locales/en/compliance.json';
import enDisputes from '@/lib/i18n/locales/en/disputes.json';
import enFinance from '@/lib/i18n/locales/en/finance.json';
import enHome from '@/lib/i18n/locales/en/home.json';
import enNav from '@/lib/i18n/locales/en/nav.json';
import enProduct from '@/lib/i18n/locales/en/product.json';
import enProfile from '@/lib/i18n/locales/en/profile.json';
import enVendor from '@/lib/i18n/locales/en/vendor.json';
import enVendorCatalog from '@/lib/i18n/locales/en/vendorCatalog.json';
import enVendorDashboard from '@/lib/i18n/locales/en/vendorDashboard.json';
import enVendorFinance from '@/lib/i18n/locales/en/vendorFinance.json';
import enVendorOnboarding from '@/lib/i18n/locales/en/vendorOnboarding.json';
import enVendorOps from '@/lib/i18n/locales/en/vendorOps.json';
import enVendorOrders from '@/lib/i18n/locales/en/vendorOrders.json';
import viAdminDashboard from '@/lib/i18n/locales/vi/adminDashboard.json';
import viAdminOperations from '@/lib/i18n/locales/vi/adminOperations.json';
import viAdminProducts from '@/lib/i18n/locales/vi/adminProducts.json';
import viAdminPromotions from '@/lib/i18n/locales/vi/adminPromotions.json';
import viAdminReviews from '@/lib/i18n/locales/vi/adminReviews.json';
import viAdminStorefront from '@/lib/i18n/locales/vi/adminStorefront.json';
import viAdminUsers from '@/lib/i18n/locales/vi/adminUsers.json';
import viAdminVendors from '@/lib/i18n/locales/vi/adminVendors.json';
import viAiAssistant from '@/lib/i18n/locales/vi/aiAssistant.json';
import viAuth from '@/lib/i18n/locales/vi/auth.json';
import viCart from '@/lib/i18n/locales/vi/cart.json';
import viCommon from '@/lib/i18n/locales/vi/common.json';
import viCompliance from '@/lib/i18n/locales/vi/compliance.json';
import viDisputes from '@/lib/i18n/locales/vi/disputes.json';
import viFinance from '@/lib/i18n/locales/vi/finance.json';
import viHome from '@/lib/i18n/locales/vi/home.json';
import viNav from '@/lib/i18n/locales/vi/nav.json';
import viProduct from '@/lib/i18n/locales/vi/product.json';
import viProfile from '@/lib/i18n/locales/vi/profile.json';
import viVendor from '@/lib/i18n/locales/vi/vendor.json';
import viVendorCatalog from '@/lib/i18n/locales/vi/vendorCatalog.json';
import viVendorDashboard from '@/lib/i18n/locales/vi/vendorDashboard.json';
import viVendorFinance from '@/lib/i18n/locales/vi/vendorFinance.json';
import viVendorOnboarding from '@/lib/i18n/locales/vi/vendorOnboarding.json';
import viVendorOps from '@/lib/i18n/locales/vi/vendorOps.json';
import viVendorOrders from '@/lib/i18n/locales/vi/vendorOrders.json';

export const defaultNS = 'auth';

export const resources = {
  vi: {
    adminDashboard: viAdminDashboard,
    adminOperations: viAdminOperations,
    adminProducts: viAdminProducts,
    adminPromotions: viAdminPromotions,
    adminReviews: viAdminReviews,
    adminStorefront: viAdminStorefront,
    adminUsers: viAdminUsers,
    adminVendors: viAdminVendors,
    aiAssistant: viAiAssistant,
    auth: viAuth,
    cart: viCart,
    common: viCommon,
    compliance: viCompliance,
    disputes: viDisputes,
    finance: viFinance,
    home: viHome,
    nav: viNav,
    product: viProduct,
    profile: viProfile,
    vendor: viVendor,
    vendorCatalog: viVendorCatalog,
    vendorDashboard: viVendorDashboard,
    vendorFinance: viVendorFinance,
    vendorOnboarding: viVendorOnboarding,
    vendorOps: viVendorOps,
    vendorOrders: viVendorOrders,
  },
  en: {
    adminDashboard: enAdminDashboard,
    adminOperations: enAdminOperations,
    adminProducts: enAdminProducts,
    adminPromotions: enAdminPromotions,
    adminReviews: enAdminReviews,
    adminStorefront: enAdminStorefront,
    adminUsers: enAdminUsers,
    adminVendors: enAdminVendors,
    aiAssistant: enAiAssistant,
    auth: enAuth,
    cart: enCart,
    common: enCommon,
    compliance: enCompliance,
    disputes: enDisputes,
    finance: enFinance,
    home: enHome,
    nav: enNav,
    product: enProduct,
    profile: enProfile,
    vendor: enVendor,
    vendorCatalog: enVendorCatalog,
    vendorDashboard: enVendorDashboard,
    vendorFinance: enVendorFinance,
    vendorOnboarding: enVendorOnboarding,
    vendorOps: enVendorOps,
    vendorOrders: enVendorOrders,
  },
} as const;

/**
 * The language the app bar's switch last stored.
 *
 * Vietnamese is the default and the fallback: the officers and the HTX staff
 * who work in this console read Vietnamese, and English exists for the few
 * screens a partner is shown. A stored choice must survive a reload, or the
 * switch looks broken.
 */
function storedLanguage(): 'vi' | 'en' {
  try {
    return globalThis.localStorage.getItem('ocopify_lang') === 'en' ? 'en' : 'vi';
  } catch {
    return 'vi';
  }
}

void i18n.use(initReactI18next).init({
  resources,
  lng: storedLanguage(),
  fallbackLng: 'vi',
  defaultNS,
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
