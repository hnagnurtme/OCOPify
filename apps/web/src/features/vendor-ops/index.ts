/**
 * The shop's self-serve surface (wave four): promotions, customer care, the
 * shop profile and the certification file, plus the platform's review queue
 * for those certificates.
 *
 * Only pages are exported: `router.tsx` imports from here, and a component
 * reachable from outside the feature is a component two features will end up
 * sharing without anybody deciding to (rule 04 §A2).
 */
export {
  AdminVendorCertificationsPage,
  AdminVendorCertificationsPanel,
} from './pages/admin-vendor-certifications-page';
export { VendorCertificationsPage } from './pages/vendor-certifications-page';
export { VendorPromotionsPage } from './pages/vendor-promotions-page';
export { VendorReviewsPage } from './pages/vendor-reviews-page';
export { VendorSettingsPage } from './pages/vendor-settings-page';

/*
 * `vendor-catalog` uploads product photos and certificate scans through the
 * same three-hop flow the shop profile uses (plan/12 §3a). One block, no
 * component: the flow and its client-side limits are `vendor-ops`'s, and a
 * second copy of them in the catalog would drift (DR-0055).
 */
export {
  DOCUMENT_MIME_TYPES,
  IMAGE_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  rejectionFor,
  uploadVendorMedia,
} from './api/upload-vendor-media';
