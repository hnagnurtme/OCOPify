import type { TFunction } from 'i18next';
import { Info } from 'lucide-react';
import type { ReactNode } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import { CertificationCard } from '@/features/vendor-catalog/components/certification-card';
import {
  optionalInt,
  SLUG_PATTERN,
  type ProductFormValues,
} from '@/features/vendor-catalog/hooks/use-product-form';
import type { VendorProductDetail } from '@/features/vendor-catalog/types';
import { Input, NumberField, Select, Stack, Textarea, type SelectOption } from '@/shared/ui';

/** Figma `737:30137` counts the description against this ceiling. */
export const DESCRIPTION_MAX = 5000;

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
  /** Read mode: every control is disabled and nothing can be typed. */
  isReadOnly?: boolean;
  categories: readonly SelectOption[];
  provinces: readonly SelectOption[];
  /** The product being edited; `undefined` while creating. */
  product: VendorProductDetail | undefined;
}

/**
 * A note that explains why a block of the form is read-only.
 *
 * A sentence, not a disabled control: an upload box that cannot upload promises
 * a feature that does not exist, while one line saying who to ask is shorter
 * and true (DR-0012 Q18).
 */
function ReadOnlyNote({ children }: { children: ReactNode }) {
  return (
    <p className="text-muted-foreground text-label flex items-start gap-2">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/**
 * The fields of the product form, grouped the six ways Figma `737:29971` groups
 * them, and returned rather than rendered so the page owns the shell: each
 * group becomes a `Card` of its own (DR-0030, DR-0033).
 *
 * `disabled` is written *after* every `{...register(...)}` spread, so that a
 * future `register(..., { disabled })` cannot land on top of the lock.
 */
export function buildProductFormSections({
  t,
  form,
  isPublished,
  isReadOnly = false,
  categories,
  provinces,
  product,
}: ProductFormSectionsOptions): ProductFormSection[] {
  const {
    register,
    watch,
    formState: { errors },
  } = form;

  /*
   * Two locks, not one. `isPublished` freezes the fields the platform reviewed
   * and explains itself in a sentence; `isReadOnly` is the detail screen, where
   * the same form is shown with nothing editable — including the four fields a
   * published product may still change (DR-0031).
   */
  const isLocked = isPublished || isReadOnly;
  const lockedReason = isPublished ? t('form.lockedWhilePublished') : undefined;
  const lockTitle = lockedReason === undefined ? {} : { title: lockedReason };

  const images = product?.images ?? [];
  const descriptionLength = watch('description').length;

  /* The certificate the sàn currently honours comes first: a product may carry
     an older, superseded one, and showing that at the top would misstate the
     file. The superseded ones stay visible underneath — they are the history
     an inspector asks about. */
  const certifications = [...(product?.certifications ?? [])].sort(
    (left, right) => Number(right.isCurrent) - Number(left.isCurrent),
  );

  return [
    {
      id: 'basic',
      title: t('form.sectionBasic'),
      hint: t('form.sectionBasicHint'),
      fields: (
        <Stack gap="normal">
          <Input
            isRequired
            label={t('form.name')}
            placeholder={t('form.namePlaceholder')}
            hint={t('form.nameHint')}
            error={errors.name?.message}
            {...register('name', { required: t('form.errors.nameRequired'), maxLength: 255 })}
            disabled={isLocked}
            {...lockTitle}
          />

          <Input
            isRequired
            label={t('form.slug')}
            placeholder={t('form.slugPlaceholder')}
            hint={isPublished ? lockedReason : t('form.slugHint')}
            error={errors.slug?.message}
            {...register('slug', {
              required: t('form.errors.slugRequired'),
              pattern: { value: SLUG_PATTERN, message: t('form.errors.slugFormat') },
              maxLength: 255,
            })}
            disabled={isLocked}
          />

          {/* Figma puts the two classifications side by side; below `sm` they
              stack, because a select squeezed to half a phone screen shows two
              words of a category path. */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              isRequired
              label={t('form.category')}
              placeholder={t('form.categoryPlaceholder')}
              options={categories}
              error={errors.categoryId?.message}
              {...register('categoryId', { required: t('form.errors.categoryRequired') })}
              disabled={isLocked}
              {...lockTitle}
            />

            <Select
              isRequired
              label={t('form.province')}
              placeholder={t('form.provincePlaceholder')}
              options={provinces}
              error={errors.originProvinceId?.message}
              {...register('originProvinceId', { required: t('form.errors.provinceRequired') })}
              disabled={isLocked}
              {...lockTitle}
            />
          </div>

          <Input
            label={t('form.packagingSpec')}
            placeholder={t('form.packagingSpecPlaceholder')}
            {...(lockedReason === undefined ? {} : { hint: lockedReason })}
            {...register('packagingSpec', { maxLength: 255 })}
            disabled={isLocked}
            {...lockTitle}
          />

          <Textarea
            label={t('form.summary')}
            placeholder={t('form.summaryPlaceholder')}
            hint={t('form.summaryHint')}
            rows={2}
            {...register('summary', { maxLength: 500 })}
            disabled={isReadOnly}
          />
        </Stack>
      ),
    },
    {
      id: 'images',
      title: t('form.sectionImages'),
      hint: t('form.sectionImagesHint'),
      fields: (
        <Stack gap="snug">
          {images.length === 0 ? (
            <p className="text-muted-foreground text-body">{t('form.imagesEmpty')}</p>
          ) : (
            <ul className="flex flex-wrap gap-3">
              {images.map((image, index) => (
                <li key={image.id} className="relative">
                  {image.image === null ? null : (
                    <img
                      src={image.image.url}
                      alt={image.altText ?? image.image.altText}
                      className="border-border rounded-surface size-28 border object-cover"
                    />
                  )}
                  {/* Figma marks the first tile `Ảnh bìa`: the album's order is
                      what decides the picture every other screen shows. */}
                  {index === 0 ? (
                    <span className="bg-primary text-primary-foreground text-caption rounded-inner absolute bottom-1 left-1 px-2 py-0.5">
                      {t('form.imagesCover')}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <ReadOnlyNote>{t('form.imagesReadOnly')}</ReadOnlyNote>
        </Stack>
      ),
    },
    {
      id: 'certification',
      title: t('form.sectionCertification'),
      hint: t('form.sectionCertificationHint'),
      fields: (
        <Stack gap="normal">
          {certifications.length === 0 ? (
            <p className="text-muted-foreground text-body">{t('certification.listEmpty')}</p>
          ) : (
            <Stack gap="snug">
              {certifications.map((certification) => (
                <CertificationCard key={certification.id} certification={certification} />
              ))}
            </Stack>
          )}
          <ReadOnlyNote>{t('certification.readOnly')}</ReadOnlyNote>
        </Stack>
      ),
    },
    {
      id: 'pricing',
      title: t('form.sectionPricing'),
      hint: t('form.sectionPricingHint'),
      fields: (
        <Stack gap="normal">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              isRequired
              label={t('form.sku')}
              placeholder={t('form.skuPlaceholder')}
              {...(lockedReason === undefined ? {} : { hint: lockedReason })}
              error={errors.sku?.message}
              {...register('sku', { required: t('form.errors.skuRequired'), maxLength: 100 })}
              disabled={isLocked}
              {...lockTitle}
            />

            <Input
              isRequired
              label={t('form.variantName')}
              placeholder={t('form.variantNamePlaceholder')}
              error={errors.variantName?.message}
              {...register('variantName', {
                required: t('form.errors.variantNameRequired'),
                maxLength: 255,
              })}
              disabled={isLocked}
              {...lockTitle}
            />
          </div>

          {/* Price and stock stay editable while published: they are the daily
              operation this whole screen exists for (DR-0012 Q9). */}
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              isRequired
              label={t('form.price')}
              unit={t('form.unitVnd')}
              min={0}
              error={errors.priceMinor?.message}
              {...register('priceMinor', { required: t('form.errors.priceRequired') })}
              disabled={isReadOnly}
            />

            <NumberField
              isRequired
              label={t('form.stock')}
              unit={t('stock.unit')}
              min={0}
              error={errors.stockQuantity?.message}
              {...register('stockQuantity', { required: t('form.errors.stockRequired') })}
              disabled={isReadOnly}
            />
          </div>
        </Stack>
      ),
    },
    {
      id: 'shipping',
      title: t('form.sectionPackaging'),
      hint: t('form.sectionPackagingHint'),
      fields: (
        <Stack gap="normal">
          {/* The whole group is frozen while the product is on sale: the
              platform reviewed these numbers and a courier quotes freight from
              them, so the API refuses them with a 409 (DR-0012 Q9). The
              sentence says so once, instead of each disabled box saying
              nothing. */}
          {lockedReason === undefined ? null : <ReadOnlyNote>{lockedReason}</ReadOnlyNote>}

          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              label={t('form.netWeight')}
              unit={t('form.unitGram')}
              min={1}
              {...register('netWeightGrams')}
              disabled={isLocked}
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
              disabled={isLocked}
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-foreground text-label font-semibold">
              {t('form.dimensions')}
            </legend>
            <div className="grid gap-4 sm:grid-cols-3">
              <NumberField
                label={t('form.length')}
                unit={t('form.unitCm')}
                min={1}
                {...register('lengthCm')}
                disabled={isLocked}
              />
              <NumberField
                label={t('form.width')}
                unit={t('form.unitCm')}
                min={1}
                {...register('widthCm')}
                disabled={isLocked}
              />
              <NumberField
                label={t('form.height')}
                unit={t('form.unitCm')}
                min={1}
                {...register('heightCm')}
                disabled={isLocked}
              />
            </div>
          </fieldset>

          <NumberField
            label={t('form.shelfLife')}
            unit={t('form.unitDay')}
            min={1}
            {...register('shelfLifeDays')}
            disabled={isLocked}
          />
        </Stack>
      ),
    },
    {
      id: 'description',
      title: t('form.sectionDescription'),
      hint: t('form.sectionDescriptionHint'),
      fields: (
        <Textarea
          label={t('form.description')}
          placeholder={t('form.descriptionPlaceholder')}
          rows={8}
          maxLength={DESCRIPTION_MAX}
          /* Figma's counter, as the field's own hint rather than a line of its
             own: it describes the control, so a screen reader hears it with
             the field instead of as stray text after it. */
          hint={t('form.descriptionCount', {
            count: descriptionLength,
            max: DESCRIPTION_MAX,
          })}
          {...register('description', { maxLength: DESCRIPTION_MAX })}
          disabled={isReadOnly}
        />
      ),
    },
  ];
}
