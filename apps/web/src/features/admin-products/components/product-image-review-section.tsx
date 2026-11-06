import { ImageOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useAdminProductDetail } from '@/features/admin-products/api/use-admin-products';
import { ProductImageActions } from '@/features/admin-products/components/product-image-actions';
import { ProductImageStatusChip } from '@/features/admin-products/components/product-image-status-chip';
import { Skeleton } from '@/shared/ui';

/**
 * The moderation view of a product's album, under the read-only form: each
 * picture with its status and, while it is `PENDING`, the two decisions. The
 * form above is the shop's own screen (DR-0050) and carries no platform verb,
 * so this block is where a reviewer acts on a picture from the product page.
 */
export function ProductImageReviewSection({ productId }: { productId: string }) {
  const { t } = useTranslation('adminProducts');
  const detail = useAdminProductDetail(productId);

  if (detail.isPending) {
    return (
      <section className="p-4 sm:p-6" aria-busy="true">
        <Skeleton className="h-32 w-full" />
        <span className="sr-only" role="status">
          {t('images.loading')}
        </span>
      </section>
    );
  }

  // The form above already reports a failed read; a second alert is noise.
  if (detail.isError) return null;

  const { images } = detail.data;

  return (
    <section aria-labelledby="product-image-review-title" className="space-y-3 p-4 sm:p-6">
      <h2 id="product-image-review-title" className="text-foreground text-heading font-semibold">
        {t('images.sectionTitle')}
      </h2>
      {images.length === 0 ? (
        <p className="text-muted-foreground text-body">{t('images.sectionEmpty')}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {images.map((image, index) => {
            const label = t('images.imageLabel', { index: index + 1, name: detail.data.name });
            return (
              <li
                key={image.id}
                className="bg-card border-border rounded-surface flex flex-col gap-3 border p-3"
              >
                <div className="bg-muted rounded-inner aspect-square overflow-hidden">
                  {image.image === null ? (
                    <div className="text-muted-foreground flex size-full items-center justify-center">
                      <ImageOff className="size-8" aria-hidden="true" />
                      <span className="sr-only">{t('images.noPreview')}</span>
                    </div>
                  ) : (
                    <img
                      src={image.image.url}
                      alt={image.image.altText === '' ? label : image.image.altText}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  )}
                </div>
                <ProductImageStatusChip status={image.status} />
                {image.status === 'PENDING' ? (
                  <ProductImageActions imageId={image.id} imageLabel={label} />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
