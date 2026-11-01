import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  VOUCHER_CODE_PATTERN,
  type VoucherFormValues,
} from '@/features/admin-promotions/components/voucher-form-values';
import { requiredInt } from '@/features/admin-promotions/format';
import { DateTimeField, Input, NumberField, Select, Textarea } from '@/shared/ui';

const PERCENT_CEILING = 100;
/** Same ceiling as `voucherFields.description` on the server. */
const DESCRIPTION_MAX_LENGTH = 2000;

interface VoucherFormFieldsProps {
  form: UseFormReturn<VoucherFormValues>;
  isLocked: (field: keyof VoucherFormValues) => boolean;
  /** "Tổng số lượng" cannot drop below what has already been redeemed. */
  usedCount: number;
}

/**
 * The two-column grid of the Figma voucher modal, plus the two fields the user
 * added on 2026-11-01: "Tên voucher" (required, `title` is NOT NULL) and "Giảm
 * tối đa" (shown only for a percentage), and "Mô tả" — with the name, the one
 * text a redeemed voucher still lets the admin change (Q36). "Thời hạn" is two date-time controls
 * rather than one free-text range (DR-0042 Lệch #22).
 */
export function VoucherFormFields({ form, isLocked, usedCount }: VoucherFormFieldsProps) {
  const { t } = useTranslation('adminPromotions');
  const {
    register,
    watch,
    formState: { errors },
  } = form;

  const isPercentage = watch('discountType') === 'PERCENTAGE';
  const lockedHint = (field: keyof VoucherFormValues): string | undefined =>
    isLocked(field) ? t('form.lockedField') : undefined;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input
        label={t('form.code')}
        placeholder={t('form.codePlaceholder')}
        isRequired
        error={errors.code?.message}
        hint={lockedHint('code') ?? t('form.codeHint')}
        disabled={isLocked('code')}
        {...register('code', {
          required: t('form.errors.codeRequired'),
          pattern: { value: VOUCHER_CODE_PATTERN, message: t('form.errors.codeFormat') },
        })}
      />
      <Input
        label={t('form.title')}
        placeholder={t('form.titlePlaceholder')}
        isRequired
        error={errors.title?.message}
        hint={lockedHint('title')}
        disabled={isLocked('title')}
        {...register('title', { required: t('form.errors.titleRequired') })}
      />
      <div className="sm:col-span-2">
        <Textarea
          label={t('form.description')}
          placeholder={t('form.descriptionPlaceholder')}
          rows={2}
          maxLength={DESCRIPTION_MAX_LENGTH}
          error={errors.description?.message}
          hint={lockedHint('description')}
          disabled={isLocked('description')}
          {...register('description', {
            maxLength: {
              value: DESCRIPTION_MAX_LENGTH,
              message: t('form.errors.descriptionLength', { max: DESCRIPTION_MAX_LENGTH }),
            },
          })}
        />
      </div>

      <Select
        label={t('form.discountType')}
        options={[
          { value: 'FIXED_AMOUNT', label: t('discountType.FIXED_AMOUNT') },
          { value: 'PERCENTAGE', label: t('discountType.PERCENTAGE') },
        ]}
        hint={lockedHint('discountType')}
        disabled={isLocked('discountType')}
        {...register('discountType')}
      />
      <NumberField
        label={t('form.discountValue')}
        placeholder={isPercentage ? t('form.percentPlaceholder') : t('form.amountPlaceholder')}
        unit={isPercentage ? t('form.unitPercent') : t('form.unitCurrency')}
        min={1}
        {...(isPercentage ? { max: PERCENT_CEILING } : {})}
        isRequired
        error={errors.discountValue?.message}
        hint={lockedHint('discountValue')}
        disabled={isLocked('discountValue')}
        {...register('discountValue', {
          required: t('form.errors.valueRequired'),
          validate: (value) => {
            const amount = requiredInt(value);
            if (amount < 1) return t('form.errors.valuePositive');
            return !isPercentage || amount <= PERCENT_CEILING || t('form.errors.percentageRange');
          },
        })}
      />

      {isPercentage ? (
        <NumberField
          label={t('form.maxDiscount')}
          placeholder={t('form.maxDiscountPlaceholder')}
          unit={t('form.unitCurrency')}
          min={1}
          hint={lockedHint('maxDiscountMinor') ?? t('form.maxDiscountHint')}
          disabled={isLocked('maxDiscountMinor')}
          {...register('maxDiscountMinor')}
        />
      ) : null}
      <NumberField
        label={t('form.minOrder')}
        placeholder={t('form.minOrderPlaceholder')}
        unit={t('form.unitCurrency')}
        min={0}
        hint={lockedHint('minOrderValueMinor')}
        disabled={isLocked('minOrderValueMinor')}
        {...register('minOrderValueMinor')}
      />

      <NumberField
        label={t('form.usageLimit')}
        placeholder={t('form.usageLimitPlaceholder')}
        min={Math.max(1, usedCount)}
        hint={t('form.usageLimitHint')}
        error={errors.usageLimit?.message}
        {...register('usageLimit', {
          validate: (value) =>
            value.trim() === '' ||
            requiredInt(value) >= Math.max(1, usedCount) ||
            t('form.errors.usageLimitMin', { min: Math.max(1, usedCount) }),
        })}
      />
      <div className="hidden sm:block" aria-hidden="true" />

      <DateTimeField
        label={t('form.startsAt')}
        error={errors.startsAt?.message}
        hint={lockedHint('startsAt')}
        disabled={isLocked('startsAt')}
        {...register('startsAt', { required: t('form.errors.datesRequired') })}
      />
      <DateTimeField
        label={t('form.expiresAt')}
        error={errors.expiresAt?.message}
        {...register('expiresAt', {
          required: t('form.errors.datesRequired'),
          // A locked start date is a disabled control, and react-hook-form
          // reports a disabled control's value as `undefined`; the default
          // value is the date the server holds.
          validate: (value, values) => {
            const start = values.startsAt || (form.formState.defaultValues?.startsAt ?? '');
            return (
              start === '' ||
              new Date(value).getTime() > new Date(start).getTime() ||
              t('form.errors.dateOrder')
            );
          },
        })}
      />
    </div>
  );
}
