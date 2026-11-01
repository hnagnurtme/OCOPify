import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useUpdatePlatformVoucher } from '@/features/admin-promotions/api/use-platform-voucher-mutations';
import {
  formatCount,
  formatDate,
  formatPrice,
  localInputToIso,
  optionalInt,
  requiredInt,
  toLocalInput,
} from '@/features/admin-promotions/format';
import type { PlatformVoucher, UpdatePlatformVoucherBody } from '@/features/admin-promotions/types';
import { Alert, Button, DataList, DateTimeField, Dialog, NumberField } from '@/shared/ui';

interface ExtendValues {
  usageLimit: string;
  expiresAt: string;
}

interface VoucherExtendDialogProps {
  voucher: PlatformVoucher;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * "Gia hạn Voucher" (`432:25911`). Figma draws the whole six-field form; here
 * only "Tổng số lượng" and "Kết thúc" are editable and the rest is read-only
 * (DR-0042 Lệch #24). Both stay open because the row is either out of days or
 * out of redemptions, and moving only the date does not revive a voucher that
 * has run out of uses.
 */
export function VoucherExtendDialog({ voucher, onClose, onSaved }: VoucherExtendDialogProps) {
  const { t, i18n } = useTranslation('adminPromotions');
  const language = i18n.language;
  const updateVoucher = useUpdatePlatformVoucher();

  const {
    register,
    handleSubmit,
    formState: { errors, dirtyFields, isDirty },
  } = useForm<ExtendValues>({
    defaultValues: {
      usageLimit: voucher.usageLimit === null ? '' : String(voucher.usageLimit),
      expiresAt: toLocalInput(voucher.expiresAt),
    },
  });

  async function onSubmit(values: ExtendValues): Promise<void> {
    const body: UpdatePlatformVoucherBody = {
      ...(dirtyFields.usageLimit === true ? { usageLimit: optionalInt(values.usageLimit) } : {}),
      ...(dirtyFields.expiresAt === true ? { expiresAt: localInputToIso(values.expiresAt) } : {}),
    };
    try {
      await updateVoucher.mutateAsync({ id: voucher.id, body });
      onSaved(t('toast.extended', { code: voucher.code }));
    } catch {
      // The message is on `updateVoucher.error` and rendered above the form.
    }
  }

  return (
    <Dialog title={t('extend.title')} closeLabel={t('common.close')} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
      >
        {updateVoucher.error === null ? null : (
          <Alert tone="danger">{updateVoucher.error.message}</Alert>
        )}
        <p className="text-muted-foreground text-body">{t('extend.description')}</p>

        <DataList
          entries={[
            { id: 'code', label: t('form.code'), value: voucher.code },
            { id: 'title', label: t('form.title'), value: voucher.title },
            {
              id: 'type',
              label: t('form.discountType'),
              value: t(`discountType.${voucher.discountType}`),
            },
            {
              id: 'minOrder',
              label: t('form.minOrder'),
              value: formatPrice(language, voucher.minOrderValueMinor),
            },
            {
              id: 'used',
              label: t('extend.used'),
              value: formatCount(language, voucher.usedCount),
            },
            {
              id: 'startsAt',
              label: t('form.startsAt'),
              value: formatDate(language, voucher.startsAt),
            },
          ]}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label={t('form.usageLimit')}
            min={Math.max(1, voucher.usedCount)}
            hint={t('extend.usageLimitHint', { used: voucher.usedCount })}
            error={errors.usageLimit?.message}
            {...register('usageLimit', {
              validate: (value) =>
                value.trim() === '' ||
                requiredInt(value) >= voucher.usedCount ||
                t('form.errors.usageLimitMin', { min: voucher.usedCount }),
            })}
          />
          <DateTimeField
            label={t('form.expiresAt')}
            error={errors.expiresAt?.message}
            {...register('expiresAt', {
              required: t('form.errors.datesRequired'),
              validate: (value) =>
                value === toLocalInput(voucher.expiresAt) ||
                new Date(value).getTime() > Date.parse(voucher.expiresAt) ||
                t('extend.errors.laterEnd'),
            })}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" disabled={updateVoucher.isPending} onClick={onClose}>
            {t('form.cancel')}
          </Button>
          <Button type="submit" disabled={!isDirty} isLoading={updateVoucher.isPending}>
            {t('form.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
