import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  useCreatePlatformVoucher,
  useUpdatePlatformVoucher,
} from '@/features/admin-promotions/api/use-platform-voucher-mutations';
import { VoucherFormFields } from '@/features/admin-promotions/components/voucher-form-fields';
import {
  BLANK_VOUCHER_FORM,
  VOUCHER_FORM_FIELDS,
  toCreateBody,
  toUpdateBody,
  toVoucherFormValues,
  type VoucherFormValues,
} from '@/features/admin-promotions/components/voucher-form-values';
import { isFieldLocked, type PlatformVoucher } from '@/features/admin-promotions/types';
import { ApiError } from '@/lib/http/client';
import { Alert, Button, Dialog } from '@/shared/ui';

interface VoucherFormDialogProps {
  /** `undefined` creates ("Tạo Voucher mới"); a voucher edits that one. */
  voucher: PlatformVoucher | undefined;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * "Tạo Voucher mới" and "Chỉnh sửa Voucher" (`430:22679`, `430:23486`): one
 * form, two titles.
 *
 * A redeemed voucher arrives with `lockedFields` already decided by the server.
 * Those controls are disabled *and* left out of the request, and only fields the
 * admin actually changed are sent: an unchanged end date sent back to a
 * redeemed voucher is a 409 ("must be later than the current one") for an edit
 * that never touched it.
 */
export function VoucherFormDialog({ voucher, onClose, onSaved }: VoucherFormDialogProps) {
  const { t } = useTranslation('adminPromotions');
  const isEditing = voucher !== undefined;
  const createVoucher = useCreatePlatformVoucher();
  const updateVoucher = useUpdatePlatformVoucher();

  const form = useForm<VoucherFormValues>({
    defaultValues: voucher === undefined ? BLANK_VOUCHER_FORM : toVoucherFormValues(voucher),
  });

  const isSaving = createVoucher.isPending || updateVoucher.isPending;
  const saveError = createVoucher.error ?? updateVoucher.error;
  const hasLocks = (voucher?.lockedFields.length ?? 0) > 0;
  // Read during render: `formState` is a proxy that only tracks what a render
  // subscribed to, and `dirtyFields` read for the first time inside the submit
  // handler is always empty.
  const { dirtyFields } = form.formState;

  /** RFC 9457 `invalidParams` land on the field they name (rule 04 §E3). */
  function showFieldErrors(error: ApiError): void {
    error.invalidParams?.forEach((param) => {
      const field = VOUCHER_FORM_FIELDS.find((candidate) => candidate === param.name);
      if (field !== undefined) form.setError(field, { message: param.reason });
    });
  }

  async function onSubmit(values: VoucherFormValues): Promise<void> {
    try {
      if (voucher === undefined) {
        await createVoucher.mutateAsync(toCreateBody(values));
        onSaved(t('toast.created', { code: values.code.trim() }));
        return;
      }

      const body = toUpdateBody(values, dirtyFields, (field) => isFieldLocked(voucher, field));
      if (Object.keys(body).length === 0) {
        onClose();
        return;
      }
      await updateVoucher.mutateAsync({ id: voucher.id, body });
      onSaved(t('toast.updated', { code: voucher.code }));
    } catch (error) {
      if (error instanceof ApiError) showFieldErrors(error);
    }
  }

  return (
    <Dialog
      title={isEditing ? t('form.editTitle') : t('form.createTitle')}
      closeLabel={t('common.close')}
      onClose={onClose}
      closeOnOverlayClick={false}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          void form.handleSubmit(onSubmit)(event);
        }}
      >
        {saveError === null ? null : <Alert tone="danger">{saveError.message}</Alert>}
        {hasLocks ? (
          <Alert tone="info" title={t('form.lockedTitle')}>
            {t('form.lockedBody', { used: voucher?.usedCount ?? 0 })}
          </Alert>
        ) : null}

        <VoucherFormFields
          form={form}
          isLocked={(field) => isFieldLocked(voucher, field)}
          usedCount={voucher?.usedCount ?? 0}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" disabled={isSaving} onClick={onClose}>
            {t('form.cancel')}
          </Button>
          <Button type="submit" isLoading={isSaving}>
            {isEditing ? t('form.save') : t('form.create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
