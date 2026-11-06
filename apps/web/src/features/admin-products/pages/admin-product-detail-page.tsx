import { VendorProductFormPage } from '@/features/vendor-catalog';

/**
 * A product opened from the moderation queue.
 *
 * It is the shop's own read-only screen rather than a side panel, so a
 * reviewer reads the same arrangement of fields a cooperative sees when it
 * fills them in (DR-0050).
 */
export function AdminProductDetailPage() {
  return <VendorProductFormPage isReadOnly audience="admin" />;
}
