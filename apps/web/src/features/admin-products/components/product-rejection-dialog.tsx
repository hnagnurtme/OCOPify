import { ImageOff, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAdminProductDetail } from '@/features/admin-products/api/use-admin-products';
import {
  PRODUCT_REJECTION_REASONS,
  isProductRejectionReason,
  type AdminProductSummary,
  type RejectProductBody,
} from '@/features/admin-products/types';
import { Badge, Button, CheckboxGroup, Dialog, Stack, Textarea } from '@/shared/ui';

/** Same ceiling as the refusal note of the onboarding review. */
const MAX_NOTE_LENGTH = 1000;

export interface ProductRejectionDialogProps {
  product: AdminProductSummary;
  isPending: boolean;
  onCancel: () => void;
  /**
   * Called with the body of `POST …/rejection`: at least one reason code, and
   * the note only when the reviewer wrote one.
   */
  onConfirm: (body: RejectProductBody) => void;
}

/**
 * "Từ chối sản phẩm" — Figma `419:20796`: a summary of the product, six
 * reasons to tick, an optional note to the cooperative, and a red confirm.
 *
 * What is ticked here is stored on the product and shown to the cooperative
 * on `/vendor/products` until it resubmits, and its owners get an in-app
 * notice (Q37).
 */
export function ProductRejectionDialog({
  product,
  isPending,
  onCancel,
  onConfirm,
}: ProductRejectionDialogProps) {
  const { t } = useTranslation('adminProducts');
  const [reasons, setReasons] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Only for the thumbnail; the list row has no image. A failed read just
  // leaves the placeholder — it must never block the decision.
  const detail = useAdminProductDetail(product.id);
  const thumbnail = detail.data?.images.find((image) => image.image !== null)?.image ?? null;

  const reasonError = isSubmitted && reasons.length === 0 ? t('reject.reasonsRequired') : undefined;

  function submit() {
    setIsSubmitted(true);
    const reasonCodes = reasons.filter(isProductRejectionReason);
    if (reasonCodes.length === 0) return;
    const trimmed = note.trim();
    onConfirm(trimmed === '' ? { reasonCodes } : { reasonCodes, note: trimmed });
  }

  return (
    <Dialog
      title={t('reject.title')}
      closeLabel={t('actions.close')}
      onClose={onCancel}
      closeOnOverlayClick={false}
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            {t('actions.cancel')}
          </Button>
          <Button variant="destructive" onClick={submit} isLoading={isPending}>
            {t('reject.confirm')}
          </Button>
        </>
      }
    >
      <Stack gap="normal">
        <div className="bg-success-light border-success-border rounded-surface flex items-center gap-3 border p-3">
          {thumbnail === null ? (
            <div className="bg-muted text-muted-foreground rounded-inner flex size-14 shrink-0 items-center justify-center">
              <ImageOff className="size-5" aria-hidden="true" />
            </div>
          ) : (
            <img
              src={thumbnail.url}
              alt={thumbnail.altText}
              className="rounded-inner size-14 shrink-0 object-cover"
            />
          )}
          <div className="min-w-0 space-y-1">
            <p className="text-foreground text-body truncate font-semibold">{product.name}</p>
            <div className="text-muted-foreground text-label flex flex-wrap items-center gap-2">
              <span>{product.vendorName ?? t('vendor.unnamed')}</span>
              {product.starRating === null ? null : (
                <Badge tone="neutral" className="gap-1">
                  {t('ocop.short', { count: product.starRating })}
                  <Star className="text-ocop-star size-4" aria-hidden="true" />
                  <span className="sr-only">{t('ocop.starUnit')}</span>
                </Badge>
              )}
            </div>
          </div>
        </div>

        <CheckboxGroup
          legend={t('reject.reasonsLegend')}
          options={PRODUCT_REJECTION_REASONS.map((reason) => ({
            value: reason,
            label: t(`reject.reasons.${reason}`),
          }))}
          value={reasons}
          onChange={setReasons}
          error={reasonError}
          isDisabled={isPending}
        />

        <Textarea
          label={t('reject.noteLabel')}
          placeholder={t('reject.notePlaceholder')}
          value={note}
          maxLength={MAX_NOTE_LENGTH}
          disabled={isPending}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </Stack>
    </Dialog>
  );
}
