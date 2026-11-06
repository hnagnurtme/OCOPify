import { Eye, EyeOff, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { formatDateTime } from '@/features/admin-reviews/format';
import type { AdminReview } from '@/features/admin-reviews/types';
import { cn } from '@/lib/utils';
import { Alert, Avatar, Button, Card, FOCUS_RING, StatusChip, TEXT_LINK } from '@/shared/ui';

import { STATUS_TONE } from './review-list';
import { ReviewRating } from './review-rating';

export interface ReviewDetailProps {
  review: AdminReview;
  /** `?vendorId=…` with the selection dropped: "this shop's other reviews". */
  vendorLink: string;
  isPending: boolean;
  onHide: () => void;
  onUnhide: () => void;
}

/**
 * The right column of "Không gian kiểm duyệt" (DR-0042 §6), read from the
 * selected row: the list carries every field the panel needs.
 *
 * Post-moderation (Q38) leaves two decisions, "Ẩn đánh giá" and "Hiện lại";
 * Figma's "Phê duyệt" and "Từ chối" belong to pre-moderation and are not drawn
 * (Lệch #38). The AI badge, the OCR box and the order code have no source
 * (Lệch #37). Photos open full size in a new tab: the review lightbox lives in
 * `features/products` and a feature does not import another feature.
 */
export function ReviewDetail({
  review,
  vendorLink,
  isPending,
  onHide,
  onUnhide,
}: ReviewDetailProps) {
  const { t, i18n } = useTranslation('adminReviews');
  const isHidden = review.status === 'HIDDEN';

  return (
    <section aria-labelledby="review-detail-heading">
      <Card className="space-y-4">
        <header className="space-y-1">
          <p className="text-muted-foreground text-caption">{t('detail.eyebrow')}</p>
          <h2 id="review-detail-heading" className="text-heading text-foreground font-semibold">
            {review.product.name}
          </h2>
          <p className="text-muted-foreground text-label">
            {t('detail.subtitle', {
              vendor: review.vendor.name,
              date: formatDateTime(i18n.language, review.createdAt),
            })}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <ReviewRating rating={review.rating} />
            {review.isVerifiedPurchase ? (
              <StatusChip tone="success" label={t('detail.verified')} />
            ) : null}
            <StatusChip tone={STATUS_TONE[review.status]} label={t(`status.${review.status}`)} />
          </div>
        </header>

        {isHidden ? (
          <Alert
            tone="warning"
            title={t('detail.hiddenTitle', {
              name: review.moderatedByName ?? t('detail.unknownAdmin'),
              date:
                review.moderatedAt === null
                  ? ''
                  : formatDateTime(i18n.language, review.moderatedAt),
            })}
          >
            <p>{t('detail.reason', { reason: review.moderationReason ?? '' })}</p>
          </Alert>
        ) : review.moderatedAt === null ? null : (
          <Alert
            tone="info"
            title={t('detail.restoredTitle', {
              name: review.moderatedByName ?? t('detail.unknownAdmin'),
              date: formatDateTime(i18n.language, review.moderatedAt),
            })}
          >
            {review.moderationReason === null ? null : (
              <p>{t('detail.previousReason', { reason: review.moderationReason })}</p>
            )}
          </Alert>
        )}

        <div className="flex items-center gap-3">
          <Avatar name={review.reviewerName} size="md" />
          <div className="min-w-0">
            <p className="text-foreground text-body font-semibold">{review.reviewerName}</p>
            {review.variantName === null ? null : (
              <p className="text-muted-foreground text-label">{review.variantName}</p>
            )}
          </div>
        </div>

        <blockquote className="border-border text-foreground text-body whitespace-pre-line border-l-4 pl-3">
          {review.content}
        </blockquote>

        {review.media.length === 0 ? null : (
          <ul aria-label={t('detail.photos')} className="flex flex-wrap gap-2">
            {review.media.map((item, index) => (
              <li key={item.url}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn('rounded-inner block overflow-hidden', FOCUS_RING)}
                >
                  <img
                    src={item.thumbnailUrl ?? item.url}
                    alt={t('detail.photoAlt', { index: index + 1 })}
                    className="bg-muted size-20 object-cover"
                    loading="lazy"
                  />
                </a>
              </li>
            ))}
          </ul>
        )}

        <div className="bg-muted rounded-surface space-y-1 p-3">
          <p className="text-foreground text-label font-semibold">{t('detail.vendorReply')}</p>
          {review.vendorReply === null ? (
            <p className="text-muted-foreground text-label">{t('detail.noReply')}</p>
          ) : (
            <>
              {review.vendorReplyAt === null ? null : (
                <p className="text-muted-foreground text-caption">
                  {t('detail.repliedAt', {
                    date: formatDateTime(i18n.language, review.vendorReplyAt),
                  })}
                </p>
              )}
              <p className="text-foreground text-label whitespace-pre-line">{review.vendorReply}</p>
            </>
          )}
        </div>

        <Link
          to={vendorLink}
          className={cn(TEXT_LINK, 'text-label inline-flex items-center gap-1')}
        >
          <Store className="size-4" aria-hidden="true" />
          {t('detail.vendorReviews', { vendor: review.vendor.name })}
        </Link>

        <footer className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-muted-foreground text-caption">{t('detail.logged')}</p>
          {isHidden ? (
            <Button variant="outline" onClick={onUnhide} isLoading={isPending}>
              <Eye className="size-4" aria-hidden="true" />
              {t('actions.unhide')}
            </Button>
          ) : (
            <Button variant="destructive" onClick={onHide} isLoading={isPending}>
              <EyeOff className="size-4" aria-hidden="true" />
              {t('actions.hide')}
            </Button>
          )}
        </footer>
      </Card>
    </section>
  );
}
