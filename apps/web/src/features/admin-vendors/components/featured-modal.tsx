import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useUpdateVendorFeatured } from '@/features/admin-vendors/api/use-vendor-actions';
import type { AdminVendor } from '@/features/admin-vendors/types';
import { vendorErrorKey } from '@/features/admin-vendors/vendor-errors';
import { Alert, Button, CheckboxField, Dialog, NumberField, Stack, useToast } from '@/shared/ui';

export interface FeaturedModalProps {
  vendor: AdminVendor;
  onClose: () => void;
}

const SORT_ORDER = /^\d+$/;

/**
 * "Gian hàng tiêu biểu". One beat, no confirmation: the action is reversible
 * and does not touch selling. It says one technical fact instead of a reason
 * field (Q-V7): the home page only lists a featured shop that has at least one
 * public product, so featuring an empty shop shows nothing, and that is not a
 * bug. There is no "reason" input because the DTO has two keys and the audit
 * row stores none; a field whose answer is thrown away is worse than no field.
 *
 * Both keys are always sent. `featuredSortOrder` is pre-filled from the current
 * value, so switching a shop off does not reset its position to 0.
 */
export function FeaturedModal({ vendor, onClose }: FeaturedModalProps) {
  const { t } = useTranslation('adminVendors');
  const { showToast } = useToast();
  const update = useUpdateVendorFeatured();

  const [isFeatured, setIsFeatured] = useState(vendor.isFeatured);
  const [order, setOrder] = useState(String(vendor.featuredSortOrder));
  const [isSubmitted, setIsSubmitted] = useState(false);

  const isOrderValid = SORT_ORDER.test(order.trim());
  const orderError = isSubmitted && !isOrderValid ? t('featured.orderInvalid') : undefined;

  function submit() {
    setIsSubmitted(true);
    if (!isOrderValid) return;
    update.mutate(
      { id: vendor.id, isFeatured, featuredSortOrder: Number(order.trim()) },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t('toasts.featured') });
          onClose();
        },
      },
    );
  }

  return (
    <Dialog
      title={t('featured.title')}
      closeLabel={t('actions.close')}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={update.isPending}>
            {t('actions.cancel')}
          </Button>
          <Button onClick={submit} isLoading={update.isPending}>
            {t('featured.submit')}
          </Button>
        </>
      }
    >
      <Stack gap="normal">
        <p className="text-muted-foreground text-label">
          {t('featured.subtitle', { name: vendor.displayName ?? vendor.name })}
        </p>
        <CheckboxField
          id="vendor-featured-flag"
          label={t('featured.isFeatured')}
          checked={isFeatured}
          disabled={update.isPending}
          onChange={(event) => {
            setIsFeatured(event.target.checked);
          }}
        />
        <NumberField
          label={t('featured.sortOrder')}
          hint={t('featured.sortOrderHint')}
          min={0}
          step={1}
          value={order}
          error={orderError}
          disabled={update.isPending}
          onChange={(event) => {
            setOrder(event.target.value);
          }}
        />
        <Alert tone="info">
          <p>{t('featured.publicProductNote')}</p>
        </Alert>
        {update.isError ? (
          <Alert tone="danger">
            <p>{t(vendorErrorKey(update.error, 'featured'))}</p>
          </Alert>
        ) : null}
      </Stack>
    </Dialog>
  );
}
