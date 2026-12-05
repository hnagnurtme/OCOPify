import { ImageOff, RotateCw } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useAdminProductImages } from '@/features/admin-products/api/use-admin-products';
import { ProductImageActions } from '@/features/admin-products/components/product-image-actions';
import { ProductImageStatusChip } from '@/features/admin-products/components/product-image-status-chip';
import type { AdminProductImageReview } from '@/features/admin-products/types';
import { cn } from '@/lib/utils';
import { OpsPagination } from '@/shared/components';
import { Button, EmptyState, ErrorState, IconButton, Skeleton, Stack } from '@/shared/ui';

const PAGE_SIZE = 12;
const SKELETON_COUNT = 6;

function QueueCard({
  item,
  vendorFallback,
}: {
  item: AdminProductImageReview;
  vendorFallback: string;
}) {
  const { t } = useTranslation('adminProducts');
  return (
    <li className="bg-card border-border rounded-surface flex flex-col gap-3 border p-3">
      <div className="bg-muted rounded-inner aspect-square overflow-hidden">
        {item.image === null ? (
          <div className="text-muted-foreground flex size-full items-center justify-center">
            <ImageOff className="size-8" aria-hidden="true" />
            <span className="sr-only">{t('images.noPreview')}</span>
          </div>
        ) : (
          <img
            src={item.image.url}
            alt={item.image.altText === '' ? item.productName : item.image.altText}
            loading="lazy"
            className="size-full object-cover"
          />
        )}
      </div>
      <div className="min-w-0 space-y-1">
        <Link
          to={`/admin/products/${item.productId}`}
          className="text-foreground text-body block truncate font-semibold hover:underline"
        >
          {item.productName}
        </Link>
        <p className="text-muted-foreground text-label truncate">
          {item.vendorName ?? vendorFallback}
        </p>
        <ProductImageStatusChip status={item.status} />
      </div>
      {item.status === 'PENDING' ? (
        <ProductImageActions imageId={item.id} imageLabel={item.productName} />
      ) : null}
    </li>
  );
}

/**
 * The "Ảnh chờ duyệt" tab: every pending product image of every shop, newest
 * first. Approved and refused images leave it as soon as the mutation settles
 * (the whole `admin-products` key is invalidated), so a reviewer works down a
 * list that gets shorter. The page number is the parent's, held in the URL.
 */
export function ProductImageQueue({
  page,
  onPageChange,
}: {
  page: number;
  onPageChange: (page: number) => void;
}) {
  const { t } = useTranslation('adminProducts');
  const images = useAdminProductImages(page, PAGE_SIZE);
  const data = images.data;
  // Approving the last image of the last page leaves an empty page that is not
  // the end of the queue; step back instead of saying "empty".
  const shouldStepBack = page > 1 && data?.items.length === 0 && data.meta.totalPages > 0;
  const lastPage = data?.meta.totalPages ?? 1;
  useEffect(() => {
    if (shouldStepBack) onPageChange(lastPage);
  }, [shouldStepBack, lastPage, onPageChange]);

  if (images.isError) {
    return (
      <ErrorState
        isInline
        title={t('images.error.title')}
        description={t('images.error.description')}
        action={
          <Button
            variant="outline"
            onClick={() => {
              void images.refetch();
            }}
          >
            {t('actions.retry')}
          </Button>
        }
      />
    );
  }

  if (images.isPending) {
    return (
      <div role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">{t('images.loading')}</span>
        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: SKELETON_COUNT }, (_, index) => (
            <li key={index}>
              <Skeleton className="aspect-square w-full" />
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const { items, meta } = images.data;

  if (items.length === 0) {
    return (
      <EmptyState
        isInline
        title={t('images.empty.title')}
        description={t('images.empty.description')}
      />
    );
  }

  return (
    <Stack gap="normal">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-label">{t('images.hint')}</p>
        <IconButton
          size="sm"
          variant="outline"
          label={t('actions.reload')}
          onClick={() => {
            void images.refetch();
          }}
          icon={
            <RotateCw
              aria-hidden="true"
              className={cn('size-4', images.isFetching && 'animate-spin')}
            />
          }
        />
      </div>
      <ul
        aria-label={t('images.listLabel')}
        aria-busy={images.isFetching}
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        {items.map((item) => (
          <QueueCard key={item.id} item={item} vendorFallback={t('vendor.unnamed')} />
        ))}
      </ul>
      <OpsPagination
        page={meta.page}
        pageSize={PAGE_SIZE}
        total={meta.total}
        totalPages={meta.totalPages}
        summary={t('images.pageSummary', { total: meta.total })}
        onPageChange={onPageChange}
      />
    </Stack>
  );
}
