import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  NO_TARGET,
  type BannerFormValues,
} from '@/features/admin-storefront/schemas/banner-form.schema';
import { BANNER_TARGET_TYPES, type BannerTargetType } from '@/features/admin-storefront/types';
import { Input, Select } from '@/shared/ui';

export interface BannerCtaFieldsProps {
  register: UseFormRegister<BannerFormValues>;
  errors: FieldErrors<BannerFormValues>;
  targetType: BannerFormValues['targetType'];
  isDisabled: boolean;
}

/**
 * Figma draws one free-text "Đường dẫn (Link)". The table cannot store a URL:
 * `ck_banners_cta` wants a button label, a target type and a target value
 * together or not at all, and the target is a slug of something the API checks
 * is public (DR-0042 deviation #28). So the one input becomes three, and
 * "Không có nút" is the choice that leaves all three empty.
 */
export function BannerCtaFields({
  register,
  errors,
  targetType,
  isDisabled,
}: BannerCtaFieldsProps) {
  const { t } = useTranslation('adminStorefront');
  const hasTarget = targetType !== NO_TARGET;

  const options = [
    { value: NO_TARGET, label: t('banners.form.targetNone') },
    ...BANNER_TARGET_TYPES.map((type: BannerTargetType) => ({
      value: type,
      label: t(`banners.form.target.${type}`),
    })),
  ];

  return (
    <fieldset className="space-y-4">
      <legend className="text-foreground text-label mb-1.5 font-medium">
        {t('banners.form.ctaGroup')}
      </legend>

      <Select
        label={t('banners.form.targetType')}
        options={options}
        disabled={isDisabled}
        {...register('targetType')}
      />

      {hasTarget ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t('banners.form.ctaLabel')}
            placeholder={t('banners.form.ctaLabelPlaceholder')}
            isRequired
            disabled={isDisabled}
            error={errors.ctaLabel?.message}
            {...register('ctaLabel')}
          />
          <Input
            label={t('banners.form.targetSlug')}
            placeholder={t('banners.form.targetSlugPlaceholder')}
            isRequired={targetType !== 'CATALOG'}
            hint={
              targetType === 'CATALOG'
                ? t('banners.form.targetSlugCatalogHint')
                : t('banners.form.targetSlugHint')
            }
            disabled={isDisabled}
            error={errors.targetSlug?.message}
            {...register('targetSlug')}
          />
        </div>
      ) : null}
    </fieldset>
  );
}
