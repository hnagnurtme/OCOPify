import { VendorProductFormPage } from '@/features/vendor-catalog/pages/vendor-product-form-page';

/**
 * "Xem chi tiết" — the edit screen with nothing editable.
 *
 * It is the same page rather than a second layout: a shop that reads a product
 * and then edits it should see one arrangement of the fields, in one order and
 * under one set of section headings. The only differences are the disabled
 * controls and a footer that offers the two transitions plus a way into the
 * editable copy (DR-0031).
 */
export function VendorProductDetailPage() {
  return <VendorProductFormPage isReadOnly />;
}
