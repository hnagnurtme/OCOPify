import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  useCreateVoucher,
  useUpdateVoucher,
  type CreateVoucherBody,
  type UpdateVoucherBody,
} from '@/features/vendor-ops/api/use-vouchers';
import type { VendorVoucher, VoucherDiscountType } from '@/features/vendor-ops/types';
import {
  Alert,
  Button,
  CheckboxField,
  Input,
  NumberField,
  Select,
  SidePanel,
  Stack,
  StickyFormBar,
  Textarea,
} from '@/shared/ui';

/** Same expression as `voucherFields.code` on the server. */
const CODE_PATTERN = /^[A-Z0-9_-]+$/;

interface FormValues {
  code: string;
  title: string;
  description: string;
  discountType: VoucherDiscountType;
  discountValue: string;
  maxDiscountMinor: string;
  minOrderValueMinor: string;
  usageLimit: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
}

const BLANK: FormValues = {
  code: '',
  title: '',
  description: '',
  discountType: 'PERCENTAGE',
  discountValue: '',
  maxDiscountMinor: '',
  minOrderValueMinor: '0',
  usageLimit: '',
  startsAt: '',
  expiresAt: '',
  isActive: true,
};

/** `''` means "leave the column null", which every optional column allows. */
function optionalInt(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function requiredInt(value: string): number {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** `<input type="datetime-local">` speaks local time without a zone. */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function toIso(localValue: string): string {
  return new Date(localValue).toISOString();
}

interface VoucherFormPanelProps {
  /** `undefined` means "create"; a voucher means "edit that one". */
  voucher: VendorVoucher | undefined;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * One panel for both creating and editing.
 *
 * A voucher that has been redeemed freezes five fields. They are disabled
 * *and* left out of the request: a disabled control whose value still ships
 * produces exactly the 409 the disabling was meant to prevent — the same rule
 * `product-form-panel.tsx` follows for a published product.
 *
 * Which fields are frozen comes from the server's `lockedFields`, not from a
 * second copy of the rule here.
 */
export function VoucherFormPanel({ voucher, onClose, onSaved }: VoucherFormPanelProps) {
  const { t } = useTranslation('vendorOps');
  const isEditing = voucher !== undefined;
  const lockedFields = voucher?.lockedFields ?? [];
  const isLocked = (field: string): boolean => lockedFields.includes(field);

  const createVoucher = useCreateVoucher();
  const updateVoucher = useUpdateVoucher(voucher?.id);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues:
      voucher === undefined
        ? BLANK
        : {
            code: voucher.code,
            title: voucher.title,
            description: voucher.description ?? '',
            discountType: voucher.discountType,
            discountValue: voucher.discountValue.toString(),
            maxDiscountMinor: voucher.maxDiscountMinor?.toString() ?? '',
            minOrderValueMinor: voucher.minOrderValueMinor.toString(),
            usageLimit: voucher.usageLimit?.toString() ?? '',
            startsAt: toLocalInput(voucher.startsAt),
            expiresAt: toLocalInput(voucher.expiresAt),
            isActive: voucher.isActive,
          },
  });

  const discountType = watch('discountType');
  const isPercentage = discountType === 'PERCENTAGE';
  const isSaving = createVoucher.isPending || updateVoucher.isPending;
  const saveError = createVoucher.error ?? updateVoucher.error;

  async function onSubmit(values: FormValues): Promise<void> {
    const pricing = {
      discountType: values.discountType,
      discountValue: requiredInt(values.discountValue),
      minOrderValueMinor: requiredInt(values.minOrderValueMinor),
      maxDiscountMinor: isPercentage ? optionalInt(values.maxDiscountMinor) : null,
    };

    if (isEditing) {
      const patch: UpdateVoucherBody = {
        title: values.title.trim(),
        description: values.description.trim() === '' ? null : values.description.trim(),
        usageLimit: optionalInt(values.usageLimit),
        startsAt: toIso(values.startsAt),
        expiresAt: toIso(values.expiresAt),
        isActive: values.isActive,
        // The frozen fields never reach the request.
        ...(isLocked('code') ? {} : { code: values.code.trim() }),
        ...(isLocked('discountValue') ? {} : pricing),
      };
      await updateVoucher.mutateAsync(patch);
      onSaved(t('promotions.toast.updated'));
      return;
    }

    const body: CreateVoucherBody = {
      code: values.code.trim(),
      title: values.title.trim(),
      ...(values.description.trim() === '' ? {} : { description: values.description.trim() }),
      ...pricing,
      usageLimit: optionalInt(values.usageLimit),
      startsAt: toIso(values.startsAt),
      expiresAt: toIso(values.expiresAt),
      isActive: values.isActive,
    };
    await createVoucher.mutateAsync(body);
    onSaved(t('promotions.toast.created'));
  }

  const lockedReason = t('promotions.form.lockedByUsage');

  return (
    <SidePanel
      title={isEditing ? t('promotions.form.editTitle') : t('promotions.form.createTitle')}
      closeLabel={t('promotions.form.close')}
      onClose={onClose}
      width="lg"
      closeOnOverlayClick={false}
      isFlush
    >
      {/* The action bar is a child of the form, not a sibling reaching it
          through `form="..."`: both behave the same in a browser, only one of
          them submits in jsdom. */}
      <form
        noValidate
        className="flex h-full flex-col"
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
      >
        <Stack gap="loose" className="min-h-0 flex-1 overflow-y-auto p-4">
          {saveError === null ? null : <Alert tone="danger">{saveError.message}</Alert>}

          <div className="space-y-1.5">
            <Input
              label={t('promotions.form.code')}
              placeholder={t('promotions.form.codePlaceholder')}
              error={errors.code?.message}
              {...register('code', {
                required: t('promotions.form.errors.codeRequired'),
                pattern: {
                  value: CODE_PATTERN,
                  message: t('promotions.form.errors.codeFormat'),
                },
              })}
              disabled={isLocked('code')}
            />
            <p className="text-muted-foreground text-label">
              {isLocked('code') ? lockedReason : t('promotions.form.codeHint')}
            </p>
          </div>

          <Input
            label={t('promotions.form.name')}
            placeholder={t('promotions.form.namePlaceholder')}
            error={errors.title?.message}
            {...register('title', { required: t('promotions.form.errors.nameRequired') })}
          />

          <Textarea
            label={t('promotions.form.description')}
            rows={3}
            {...register('description', { maxLength: 2000 })}
          />

          <Select
            label={t('promotions.form.discountType')}
            options={[
              { value: 'PERCENTAGE', label: t('promotions.discountType.PERCENTAGE') },
              { value: 'FIXED_AMOUNT', label: t('promotions.discountType.FIXED_AMOUNT') },
            ]}
            {...register('discountType')}
            disabled={isLocked('discountType')}
          />

          <NumberField
            label={t('promotions.form.discountValue')}
            unit={
              isPercentage ? t('promotions.form.unitPercent') : t('promotions.form.unitCurrency')
            }
            min={1}
            {...(isPercentage ? { max: 100 } : {})}
            error={errors.discountValue?.message}
            {...register('discountValue', {
              required: t('promotions.form.errors.valueRequired'),
              validate: (value) =>
                !isPercentage ||
                requiredInt(value) <= 100 ||
                t('promotions.form.errors.percentageRange'),
            })}
            disabled={isLocked('discountValue')}
          />

          {/* A fixed-amount voucher has no ceiling to cap, so the field is not
              rendered at all rather than rendered and ignored. */}
          {isPercentage ? (
            <NumberField
              label={t('promotions.form.maxDiscount')}
              unit={t('promotions.form.unitCurrency')}
              min={1}
              {...register('maxDiscountMinor')}
              disabled={isLocked('maxDiscountMinor')}
            />
          ) : null}

          <NumberField
            label={t('promotions.form.minOrder')}
            unit={t('promotions.form.unitCurrency')}
            min={0}
            {...register('minOrderValueMinor')}
            disabled={isLocked('minOrderValueMinor')}
          />

          <NumberField
            label={t('promotions.form.usageLimit')}
            unit={t('promotions.form.unitTimes')}
            min={1}
            hint={t('promotions.form.usageLimitHint')}
            {...register('usageLimit')}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              type="datetime-local"
              label={t('promotions.form.startsAt')}
              error={errors.startsAt?.message}
              {...register('startsAt', { required: t('promotions.form.errors.datesRequired') })}
            />
            <Input
              type="datetime-local"
              label={t('promotions.form.expiresAt')}
              error={errors.expiresAt?.message}
              {...register('expiresAt', {
                required: t('promotions.form.errors.datesRequired'),
                validate: (value, formValues) =>
                  new Date(value).getTime() > new Date(formValues.startsAt).getTime() ||
                  t('promotions.form.errors.dateOrder'),
              })}
            />
          </div>

          <CheckboxField label={t('promotions.form.isActive')} {...register('isActive')} />
        </Stack>

        <StickyFormBar>
          <Button variant="outline" onClick={onClose}>
            {t('promotions.form.cancel')}
          </Button>
          <Button type="submit" isLoading={isSaving}>
            {t('promotions.form.submit')}
          </Button>
        </StickyFormBar>
      </form>
    </SidePanel>
  );
}
