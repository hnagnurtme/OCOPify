import { useParams } from 'react-router-dom';

import { ProductImageReviewSection } from '@/features/admin-products/components/product-image-review-section';
import { VendorProductFormPage } from '@/features/vendor-catalog';

/**
 * A product opened from the moderation queue.
 *
 * It is the shop's own read-only screen rather than a side panel, so a
 * reviewer reads the same arrangement of fields a cooperative sees when it
 * fills them in (DR-0050). Below it sits the one thing the shop's screen has no
 * place for: each picture's moderation status and the approve / refuse buttons.
 */
export function AdminProductDetailPage() {
  const { productId } = useParams<{ productId: string }>();

  return (
    <VendorProductFormPage isReadOnly audience="admin">
      {productId === undefined ? null : <ProductImageReviewSection productId={productId} />}
    </VendorProductFormPage>
  );
}
