import { Check, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useApproveProductImage,
  useRejectProductImage,
} from '@/features/admin-products/api/use-admin-product-mutations';
import type { ApiError } from '@/lib/http/client';
import { Alert, Button, ConfirmDialog, useToast } from '@/shared/ui';

export interface ProductImageActionsProps {
  /** The `product_images` row id. */
  imageId: string;
  /** Names the image for assistive tech, so ten "Duyệt" buttons stay distinguishable. */
  imageLabel: string;
}

/**
 * Approve and refuse one pending image. Approve goes straight through: the
 * reviewer has just looked at the picture. Refuse asks first because the file
 * is deleted from the bucket afterwards (DR-0055); no reason is kept (Q67).
 *
 * A 409 — someone else got there first — is printed word for word under the
 * buttons rather than in a toast that leaves before it is read.
 */
export function ProductImageActions({ imageId, imageLabel }: ProductImageActionsProps) {
  const { t } = useTranslation('adminProducts');
  const { showToast } = useToast();
  const approve = useApproveProductImage();
  const reject = useRejectProductImage();
  const [isConfirmingReject, setIsConfirmingReject] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const isBusy = approve.isPending || reject.isPending;

  function onApprove() {
    setFailure(null);
    approve.mutate(
      { imageId },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('images.toast.approved') });
        },
        onError: (error: ApiError) => {
          setFailure(error.message);
        },
      },
    );
  }

  function onReject() {
    setFailure(null);
    reject.mutate(
      { imageId },
      {
        onSuccess: () => {
          setIsConfirmingReject(false);
          showToast({ type: 'success', message: t('images.toast.rejected') });
        },
        onError: (error: ApiError) => {
          setIsConfirmingReject(false);
          setFailure(error.message);
        },
      },
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          isLoading={approve.isPending}
          disabled={isBusy}
          aria-label={t('images.approveAria', { name: imageLabel })}
          onClick={onApprove}
        >
          <Check className="size-4" aria-hidden="true" />
          {t('images.approve')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={isBusy}
          aria-label={t('images.rejectAria', { name: imageLabel })}
          onClick={() => {
            setFailure(null);
            setIsConfirmingReject(true);
          }}
        >
          <X className="size-4" aria-hidden="true" />
          {t('images.reject')}
        </Button>
      </div>

      {failure === null ? null : <Alert tone="danger">{failure}</Alert>}

      {isConfirmingReject ? (
        <ConfirmDialog
          title={t('images.confirmRejectTitle')}
          message={t('images.confirmRejectMessage', { name: imageLabel })}
          confirmLabel={t('images.reject')}
          cancelLabel={t('actions.cancel')}
          closeLabel={t('actions.close')}
          tone="danger"
          isPending={reject.isPending}
          onCancel={() => {
            setIsConfirmingReject(false);
          }}
          onConfirm={onReject}
        />
      ) : null}
    </div>
  );
}
