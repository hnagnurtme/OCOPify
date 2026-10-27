import { Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useRemoveReviewReply, useReplyToReview } from '@/features/vendor-ops/api/use-reviews';
import { formatDate } from '@/features/vendor-ops/format';
import type { VendorReview } from '@/features/vendor-ops/types';
import { Badge, Button, Card, Stack, Textarea, useToast } from '@/shared/ui';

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

  return (
    <Card>
      <Stack gap="normal">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Stack direction="row" gap="snug">
            <span className="text-foreground text-body font-semibold">{review.reviewerName}</span>
            {review.isVerifiedPurchase ? (
              <Badge tone="success">{t('reviews.verifiedPurchase')}</Badge>
            ) : null}
          </Stack>

          <Stack direction="row" gap="snug">
            {/* The number is written out beside the icons: colour and shape
                alone do not carry a rating to a screen reader. */}
            <span
              className="text-warning text-label inline-flex items-center gap-1"
              aria-label={String(review.rating)}
            >
              <Star className="size-4" aria-hidden="true" />
              {review.rating}
            </span>
            <span className="text-muted-foreground text-label">
              {formatDate(i18n.language, review.createdAt)}
            </span>
          </Stack>
        </div>

        <p className="text-muted-foreground text-label">
          {review.productName}
          {review.variantName === null ? '' : ` · ${review.variantName}`}
        </p>

        <p className="text-foreground text-body">{review.content}</p>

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
              <Button
                size="sm"
                variant="ghost"
                isLoading={removeReply.isPending}
                onClick={onRemoveReply}
              >
                {t('reviews.reply.remove')}
              </Button>
            )}
          </Stack>
        )}
      </Stack>
    </Card>
  );
}
