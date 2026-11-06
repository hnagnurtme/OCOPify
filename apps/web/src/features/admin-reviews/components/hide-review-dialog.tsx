import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { AdminReview } from '@/features/admin-reviews/types';
import { Button, CheckboxGroup, Dialog, Stack, Textarea } from '@/shared/ui';

import { ReviewRating } from './review-rating';

/** Same ceiling as `HideAdminReviewSchema` on the server. */
const MAX_REASON_LENGTH = 1000;

/**
 * Figma's four grounds ("Lý do vi phạm", DR-0042 §6). The API stores one free
 * text reason, so the ticked grounds and the note are joined into it; the
 * grounds are a shortcut for writing that text, not a separate column.
 */
export const HIDING_GROUNDS = [
  'OFF_PLATFORM_CONTACT',
  'ABUSIVE',
  'SPAM',
  'SENSITIVE_IMAGE',
] as const;

export interface HideReviewDialogProps {
  review: AdminReview;
  isPending: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

/**
 * "Ẩn đánh giá": a reason is required (Q38), either a ticked ground or a note.
 * Hiding takes the review off the product page and out of the public average
 * at once, which the dialog says before the admin confirms.
 */
export function HideReviewDialog({
  review,
  isPending,
  onCancel,
  onConfirm,
}: HideReviewDialogProps) {
  const { t } = useTranslation('adminReviews');
  const [grounds, setGrounds] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);

  const reason = [
    ...HIDING_GROUNDS.filter((ground) => grounds.includes(ground)).map((ground) =>
      t(`hide.grounds.${ground}`),
    ),
    ...(note.trim() === '' ? [] : [note.trim()]),
  ]
    .join('. ')
    .slice(0, MAX_REASON_LENGTH);

  const reasonError = isSubmitted && reason === '' ? t('hide.reasonRequired') : undefined;

  function submit() {
    setIsSubmitted(true);
    if (reason === '') return;
    onConfirm(reason);
  }

  return (
    <Dialog
      title={t('hide.title')}
      closeLabel={t('actions.close')}
      onClose={onCancel}
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            {t('actions.cancel')}
          </Button>
          <Button variant="destructive" onClick={submit} isLoading={isPending}>
            {t('hide.confirm')}
          </Button>
        </>
      }
    >
      <Stack gap="normal">
        <div className="bg-muted rounded-surface space-y-1 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-foreground text-body font-semibold">{review.reviewerName}</span>
            <ReviewRating rating={review.rating} />
          </div>
          <p className="text-muted-foreground text-label">
            {t('list.where', { product: review.product.name, vendor: review.vendor.name })}
          </p>
          <p className="text-foreground text-label line-clamp-3">{review.content}</p>
        </div>

        <p className="text-muted-foreground text-body">{t('hide.effect')}</p>

        <CheckboxGroup
          legend={t('hide.groundsLegend')}
          options={HIDING_GROUNDS.map((ground) => ({
            value: ground,
            label: t(`hide.grounds.${ground}`),
          }))}
          value={grounds}
          onChange={setGrounds}
          error={reasonError}
          isDisabled={isPending}
        />

        <Textarea
          label={t('hide.noteLabel')}
          placeholder={t('hide.notePlaceholder')}
          value={note}
          maxLength={MAX_REASON_LENGTH}
          disabled={isPending}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </Stack>
    </Dialog>
  );
}
