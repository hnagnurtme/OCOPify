export { VendorProductsPage } from './pages/vendor-products-page';
export { certificationExpiry, summariseCertifications } from './certification';
export type { CertificationExpiry } from './certification';
export { VendorProductFormPage } from './pages/vendor-product-form-page';
export { VendorProductDetailPage } from './pages/vendor-product-detail-page';

/*
 * `Alert-OCOP` on the overview screen reads the same certificate list the
 * product screen reads (plan/08 §4.3). The hook crosses the feature boundary;
 * the banner component does not, because the two screens word the warning
 * differently and sit beside different actions.
 */
export { useVendorCertifications } from './api/use-vendor-certifications';
