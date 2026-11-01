import { ImageOff, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAdminProductDetail } from '@/features/admin-products/api/use-admin-products';
import {
  PRODUCT_REJECTION_REASONS,
  type AdminProductSummary,
} from '@/features/admin-products/types';
import { Alert, Badge, Button, CheckboxGroup, Dialog, Stack, Textarea } from '@/shared/ui';

/** Same ceiling as the refusal note of the onboarding review. */
const MAX_NOTE_LENGTH = 1000;

export interface ProductRejectionDialogProps {
  product: AdminProductSummary;
  isPending: boolean;
  onCancel: () => void;
  /**
   * Called with what the reviewer picked. The page sends only the product id
   * today: `DELETE …/publication` takes no body, and the endpoint that would
   * keep the reasons is Q37's `POST …/rejection`, not built yet.
   */
  onConfirm: (input: { reasons: string[]; note: string }) => void;
}

/**
 * "Từ chối sản phẩm" — Figma `419:20796`: a summary of the product, six
 * reasons to tick, an optional note to the cooperative, and a red confirm.
 *
 * One honest difference from the drawing: an `Alert` says the reasons are not
 * delivered yet. The dialog moves the product back to `DRAFT` and nothing
 * else, and a form that reads as "the cooperative will see this" when it will
 * not is the kind of promise rule 11 §F2 forbids.
 *
 * TODO(Q37): send `{ reasonCodes, note }` to `POST admin/products/:id/rejection`
 * once the migration and endpoint exist, and drop the `Alert`.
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
    if (reasons.length === 0) return;
    onConfirm({ reasons, note: note.trim() });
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

        <Alert tone="info">{t('reject.notDelivered')}</Alert>
      </Stack>
    </Dialog>
  );
}
