import { ImageIcon, MessageSquareText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { formatDateTime } from '@/features/admin-reviews/format';
import type { AdminReview } from '@/features/admin-reviews/types';
import { cn } from '@/lib/utils';
import { OpsStatusBadge } from '@/shared/components';
import { FOCUS_RING_INSET, Skeleton } from '@/shared/ui';

import { ReviewRating } from './review-rating';

export const STATUS_TONE = { APPROVED: 'success', HIDDEN: 'neutral' } as const;

export interface ReviewListProps {
  label: string;
  items: readonly AdminReview[];
  selectedId: string | null;
  isLoading: boolean;
  /** Builds `?review=<id>` while keeping the current filters and page. */
  linkTo: (patch: Record<string, string | undefined>) => string;
}

/**
 * The left column of "Không gian kiểm duyệt" (DR-0042 §6). Figma draws a
 * selectable queue; `SelectableList` is not built yet, so this is a list of
 * links carrying `aria-current` on the open review — the URL holds the
 * selection, so back and forward move between reviews and a link can be
 * shared.
 *
 * Figma's "RV-…" code and risk line ("Có ảnh · Rủi ro cao") have no source
 * (Lệch #37); each row shows the reviewer, the stars, the product and shop, a
 * photo marker and the date instead.
 */
export function ReviewList({ label, items, selectedId, isLoading, linkTo }: ReviewListProps) {
  const { t, i18n } = useTranslation('adminReviews');

  if (isLoading) {
    return (
      <div aria-busy="true" className="divide-border divide-y">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="space-y-2 p-4">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <ul aria-label={label} className="divide-border divide-y">
      {items.map((review) => {
        const isSelected = review.id === selectedId;
        return (
          <li key={review.id}>
            <Link
              to={linkTo({ review: review.id })}
              aria-current={isSelected ? 'true' : undefined}
              className={cn(
                'hover:bg-muted block space-y-1 border-l-4 p-4 transition-colors',
                FOCUS_RING_INSET,
                isSelected ? 'border-primary bg-selected' : 'border-transparent',
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-foreground text-body font-semibold">
                  {review.reviewerName}
                </span>
                <ReviewRating rating={review.rating} />
                {review.status === 'HIDDEN' ? (
                  <OpsStatusBadge tone={STATUS_TONE.HIDDEN} label={t('status.HIDDEN')} />
                ) : null}
                {isSelected ? (
                  <OpsStatusBadge tone="success" label={t('list.viewing')} className="ml-auto" />
                ) : null}
              </div>
              <p className="text-muted-foreground text-label truncate">
                {t('list.where', { product: review.product.name, vendor: review.vendor.name })}
              </p>
              <p className="text-foreground text-label line-clamp-2">{review.content}</p>
              <p className="text-muted-foreground text-caption flex flex-wrap items-center gap-x-3">
                <span>{formatDateTime(i18n.language, review.createdAt)}</span>
                {review.media.length > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon className="size-3" aria-hidden="true" />
                    {t('list.photos', { count: review.media.length })}
                  </span>
                ) : null}
                {review.vendorReply === null ? null : (
                  <span className="inline-flex items-center gap-1">
                    <MessageSquareText className="size-3" aria-hidden="true" />
                    {t('list.replied')}
                  </span>
                )}
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
