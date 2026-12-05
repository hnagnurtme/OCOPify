import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useRemoveReviewReply, useReplyToReview } from '@/features/vendor-ops/api/use-reviews';
import { ReviewMediaGallery } from '@/features/vendor-ops/components/review-media-gallery';
import { ReviewStars } from '@/features/vendor-ops/components/review-stars';
import { formatDate } from '@/features/vendor-ops/format';
import type { VendorReview } from '@/features/vendor-ops/types';
import { ConfirmActionButton, OpsStatusBadge } from '@/shared/components';
import { Avatar, Button, Card, Stack, Textarea, useToast } from '@/shared/ui';

interface ReviewCardProps {
  review: VendorReview;
}

/**
 * One review, with the reply opening in place rather than in a panel: a shop
 * answering ten reviews should not open and close ten overlays.
 *
 * `PUT` for both writing and editing — one idempotent act, and the server
 * writes exactly two columns either way (plan/06 §4.2).
 */
export function ReviewCard({ review }: ReviewCardProps) {
  const { t, i18n } = useTranslation('vendorOps');
  const { showToast } = useToast();
  const replyToReview = useReplyToReview();
  const removeReply = useRemoveReviewReply();

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(review.vendorReply ?? '');

  function onSubmitReply(): void {
    replyToReview.mutate(
      { id: review.id, body: draft.trim() },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('reviews.toast.replySaved') });
          setIsEditing(false);
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
        },
      },
    );
  }

  function onRemoveReply(): void {
    removeReply.mutate(review.id, {
      onSuccess: () => {
        showToast({ type: 'success', message: t('reviews.toast.replyRemoved') });
        setDraft('');
        setIsEditing(false);
      },
      onError: (error) => {
        showToast({ type: 'error', message: error.message });
      },
    });
  }

  const avatarUrl = review.reviewerAvatarUrl;

  return (
    <Card>
      <Stack gap="normal">
        <div className="flex items-start gap-3">
          {avatarUrl === null ? (
            <Avatar name={review.reviewerName} size="md" />
          ) : (
            <img
              src={avatarUrl}
              alt=""
              className="rounded-pill bg-muted size-9 shrink-0 object-cover"
            />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="text-foreground text-body font-semibold">
                  {review.reviewerName}
                </span>
                {review.isVerifiedPurchase ? (
                  <OpsStatusBadge tone="success" label={t('reviews.verifiedPurchase')} />
                ) : null}
              </div>
              <span className="text-muted-foreground text-caption">
                {formatDate(i18n.language, review.createdAt)}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2">
              <ReviewStars
                rating={review.rating}
                label={t('reviews.ratingLabel', { rating: review.rating })}
              />
              <span className="text-warning text-label font-semibold">{review.rating}</span>
            </div>
          </div>
        </div>

        <p className="text-muted-foreground bg-muted rounded-inner text-label px-3 py-2">
          {review.productName}
          {review.variantName === null ? '' : ` · ${review.variantName}`}
        </p>

        <p className="text-foreground text-body">{review.content}</p>

        <ReviewMediaGallery media={review.media} reviewerName={review.reviewerName} />

        {review.vendorReply !== null && !isEditing ? (
          <div className="bg-muted rounded-surface p-3">
            <p className="text-muted-foreground text-label font-semibold">
              {t('reviews.reply.label')}
            </p>
            <p className="text-foreground text-body">{review.vendorReply}</p>
          </div>
        ) : null}

        {isEditing ? (
          <Stack gap="snug">
            <Textarea
              label={t('reviews.reply.label')}
              placeholder={t('reviews.reply.placeholder')}
              rows={3}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
              }}
            />
            <Stack direction="row" gap="snug">
              <Button
                size="sm"
                isLoading={replyToReview.isPending}
                disabled={draft.trim() === ''}
                onClick={onSubmitReply}
              >
                {review.vendorReply === null
                  ? t('reviews.reply.submit')
                  : t('reviews.reply.update')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setDraft(review.vendorReply ?? '');
                  setIsEditing(false);
                }}
              >
                {t('reviews.reply.cancel')}
              </Button>
            </Stack>
          </Stack>
        ) : (
          <Stack direction="row" gap="snug">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setIsEditing(true);
              }}
            >
              {review.vendorReply === null ? t('reviews.reply.open') : t('reviews.reply.update')}
            </Button>
            {review.vendorReply === null ? null : (
              <ConfirmActionButton
                size="sm"
                variant="ghost"
                label={t('reviews.reply.remove')}
                isLoading={removeReply.isPending}
                confirm={{
                  title: t('reviews.reply.remove'),
                  message: review.productName,
                  tone: 'danger',
                }}
                onConfirm={onRemoveReply}
              />
            )}
          </Stack>
        )}
      </Stack>
    </Card>
  );
}
