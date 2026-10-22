import type { TFunction } from 'i18next';
import type { ReactNode } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import {
  optionalInt,
  SLUG_PATTERN,
  type ProductFormValues,
} from '@/features/vendor-catalog/hooks/use-product-form';
import { Input, NumberField, Select, Stack, Textarea, type SelectOption } from '@/shared/ui';

export interface ProductFormSection {
  id: string;
  title: string;
  hint: string;
  fields: ReactNode;
}

export interface ProductFormSectionsOptions {
  t: TFunction<'vendorCatalog'>;
  form: UseFormReturn<ProductFormValues>;
  isPublished: boolean;
  categories: readonly SelectOption[];
  provinces: readonly SelectOption[];
}

/**
 * The seventeen fields of the product form, grouped the way Figma `737:29971`
 * groups them, and returned rather than rendered: the side panel stacks the
 * groups behind one heading each, the full page puts each group in its own
 * `Card` (DR-0030). One list of fields, two shells.
 *
 * `disabled` is written *after* every `{...register(...)}` spread, so that a
 * future `register(..., { disabled })` cannot land on top of the lock.
 */
export function buildProductFormSections({
  t,
  form,
  isPublished,
  categories,
  provinces,
}: ProductFormSectionsOptions): ProductFormSection[] {
  const {
    register,
    formState: { errors },
  } = form;

  const lockedReason = isPublished ? t('form.lockedWhilePublished') : undefined;
  const lockTitle = lockedReason === undefined ? {} : { title: lockedReason };

  return [
    {
      id: 'basic',
      title: t('form.sectionBasic'),
      hint: t('form.sectionBasicHint'),
      fields: (
        <Stack gap="normal">
          <Input
            label={t('form.name')}
            placeholder={t('form.namePlaceholder')}
            error={errors.name?.message}
            {...register('name', { required: t('form.errors.nameRequired'), maxLength: 255 })}
            disabled={isPublished}
            {...lockTitle}
          />

          <div className="space-y-1.5">
            <Input
              label={t('form.slug')}
              placeholder={t('form.slugPlaceholder')}
              error={errors.slug?.message}
              {...register('slug', {
                required: t('form.errors.slugRequired'),
                pattern: { value: SLUG_PATTERN, message: t('form.errors.slugFormat') },
                maxLength: 255,
              })}
              disabled={isPublished}
            />
            <p className="text-muted-foreground text-label">
              {isPublished ? lockedReason : t('form.slugHint')}
            </p>
          </div>

          <Select
            label={t('form.category')}
            placeholder={t('form.categoryPlaceholder')}
            options={categories}
            error={errors.categoryId?.message}
            {...register('categoryId', { required: t('form.errors.categoryRequired') })}
            disabled={isPublished}
            {...lockTitle}
          />

          <Select
            label={t('form.province')}
            placeholder={t('form.provincePlaceholder')}
            options={provinces}
            error={errors.originProvinceId?.message}
            {...register('originProvinceId', { required: t('form.errors.provinceRequired') })}
            disabled={isPublished}
            {...lockTitle}
          />

          <Textarea
            label={t('form.summary')}
            placeholder={t('form.summaryPlaceholder')}
            rows={2}
            {...register('summary', { maxLength: 500 })}
          />
        </Stack>
      ),
    },
    {
      id: 'certification',
      title: t('form.sectionCertification'),
      hint: t('form.sectionCertificationHint'),
      fields: <p className="text-muted-foreground text-body">{t('certification.readOnly')}</p>,
    },
    {
      id: 'pricing',
      title: t('form.sectionPricing'),
      hint: t('form.sectionPricingHint'),
      fields: (
        <Stack gap="normal">
          <Input
            label={t('form.sku')}
            placeholder={t('form.skuPlaceholder')}
            error={errors.sku?.message}
            {...register('sku', { required: t('form.errors.skuRequired'), maxLength: 100 })}
            disabled={isPublished}
            {...lockTitle}
          />

          <Input
            label={t('form.variantName')}
            placeholder={t('form.variantNamePlaceholder')}
            error={errors.variantName?.message}
            {...register('variantName', {
              required: t('form.errors.variantNameRequired'),
              maxLength: 255,
            })}
            disabled={isPublished}
            {...lockTitle}
          />

          {/* Price and stock stay editable while published: they are the daily
              operation this whole screen exists for (DR-0012 Q9). */}
          <NumberField
            label={t('form.price')}
            unit={t('form.unitVnd')}
            min={0}
            error={errors.priceMinor?.message}
            {...register('priceMinor', { required: t('form.errors.priceRequired') })}
          />

          <NumberField
            label={t('form.stock')}
            unit={t('stock.unit')}
            min={0}
            error={errors.stockQuantity?.message}
            {...register('stockQuantity', { required: t('form.errors.stockRequired') })}
          />
        </Stack>
      ),
    },
    {
      id: 'shipping',
      title: t('form.sectionPackaging'),
      hint: t('form.sectionPackagingHint'),
      fields: (
        <Stack gap="normal">
          <Input
            label={t('form.packagingSpec')}
            placeholder={t('form.packagingSpecPlaceholder')}
            {...register('packagingSpec', { maxLength: 255 })}
            disabled={isPublished}
            {...lockTitle}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              label={t('form.netWeight')}
              unit={t('form.unitGram')}
              min={1}
              {...register('netWeightGrams')}
              disabled={isPublished}
            />
            <NumberField
              label={t('form.grossWeight')}
              unit={t('form.unitGram')}
              min={1}
              error={errors.grossWeightGrams?.message}
              {...register('grossWeightGrams', {
                validate: (value, values) => {
                  const net = optionalInt(values.netWeightGrams);
                  const gross = optionalInt(value);
                  if (net === undefined || gross === undefined) return true;
                  return gross >= net || t('form.errors.grossWeightOrder');
                },
              })}
              disabled={isPublished}
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-foreground text-label font-medium">
              {t('form.dimensions')}
            </legend>
            <div className="grid gap-4 sm:grid-cols-3">
              <NumberField
                label={t('form.length')}
                unit={t('form.unitCm')}
                min={1}
                {...register('lengthCm')}
                disabled={isPublished}
              />
              <NumberField
                label={t('form.width')}
                unit={t('form.unitCm')}
                min={1}
                {...register('widthCm')}
                disabled={isPublished}
              />
              <NumberField
                label={t('form.height')}
                unit={t('form.unitCm')}
                min={1}
                {...register('heightCm')}
                disabled={isPublished}
              />
            </div>
          </fieldset>

          <NumberField
            label={t('form.shelfLife')}
            unit={t('form.unitDay')}
            min={1}
            {...register('shelfLifeDays')}
            disabled={isPublished}
          />
        </Stack>
      ),
    },
    {
      id: 'description',
      title: t('form.sectionDescription'),
      hint: t('form.sectionDescriptionHint'),
      fields: <Textarea label={t('form.description')} rows={8} {...register('description')} />,
    },
  ];
}
