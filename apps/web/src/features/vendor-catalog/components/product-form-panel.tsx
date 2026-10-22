import { useRef } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  useCategoryOptions,
  useProvinceOptions,
} from '@/features/vendor-catalog/api/use-catalog-reference';
import {
  useCreateProduct,
  useCreateVariant,
  useSubmitForReview,
  useUpdateProduct,
  useUpdateVariant,
} from '@/features/vendor-catalog/api/use-product-mutations';
import { useVendorProductDetail } from '@/features/vendor-catalog/api/use-vendor-products';
import { toProductStatus } from '@/features/vendor-catalog/types';
import type { CreateVariantBody, UpdateVariantBody } from '@/features/vendor-catalog/types';
import {
  Alert,
  Button,
  Input,
  NumberField,
  Select,
  SidePanel,
  Stack,
  StickyFormBar,
  Textarea,
} from '@/shared/ui';

/** Same expression as `CreateProductSchema` and `ck_products_slug`. */
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

interface FormValues {
  name: string;
  slug: string;
  categoryId: string;
  originProvinceId: string;
  summary: string;
  description: string;
  sku: string;
  variantName: string;
  priceMinor: string;
  stockQuantity: string;
  packagingSpec: string;
  netWeightGrams: string;
  grossWeightGrams: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  shelfLifeDays: string;
}

const BLANK: FormValues = {
  name: '',
  slug: '',
  categoryId: '',
  originProvinceId: '',
  summary: '',
  description: '',
  sku: '',
  variantName: '',
  priceMinor: '0',
  stockQuantity: '0',
  packagingSpec: '',
  netWeightGrams: '',
  grossWeightGrams: '',
  lengthCm: '',
  widthCm: '',
  heightCm: '',
  shelfLifeDays: '',
};

/** `''` means "leave the column null", which is what every optional column is. */
function optionalInt(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return undefined;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function requiredInt(value: string): number {
  return optionalInt(value) ?? 0;
}

function optionalText(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

export interface ProductFormPanelProps {
  /** `undefined` creates; a uuid edits that product. */
  productId: string | undefined;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function SectionHeading({ title, hint }: { title: string; hint: string }) {
  return (
    <div>
      <h3 className="text-foreground text-heading font-semibold">{title}</h3>
      <p className="text-muted-foreground text-label">{hint}</p>
    </div>
  );
}

/**
 * Create and edit, in one panel.
 *
 * Three titled groups rather than the four-step wizard of Figma `497:41555`:
 * step 3's cold-chain block is out of scope for the MVP and step 4 was a review
 * screen, which leaves three groups for thirteen fields — and a wizard of three
 * steps over thirteen fields is two extra clicks to see what one scroll shows
 * (DR-0014).
 *
 * The locking rule is the reason this component knows about `PUBLISHED` at all.
 * `VendorProductsService` refuses `name`, `slug`, `categoryId` and
 * `originProvinceId` on a published product, and refuses the SKU, the variant
 * name and all seven packaging columns with it. Both halves of that rule are
 * applied here: the control is disabled *and* the field is left out of the
 * payload, because a disabled input whose value still ships produces the 409
 * the disabling was meant to prevent.
 */
export function ProductFormPanel({ productId, onClose, onSaved }: ProductFormPanelProps) {
  const { t } = useTranslation('vendorCatalog');
  const isEditing = productId !== undefined;

  const categories = useCategoryOptions();
  const provinces = useProvinceOptions();
  const detail = useVendorProductDetail(productId);
  const product = detail.data;
  const defaultVariant = product?.variants.find((variant) => variant.isDefault) ?? null;
  const isPublished =
    product === undefined ? false : toProductStatus(product.status) === 'PUBLISHED';
  const isDraft = product !== undefined && toProductStatus(product.status) === 'DRAFT';

  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct(productId);
  const createVariant = useCreateVariant();
  const updateVariant = useUpdateVariant(defaultVariant?.id);
  const submitForReview = useSubmitForReview(productId);

  /*
   * "Lưu bản nháp" and "Gửi duyệt" are two acts, not one button that guesses
   * (plan/06 §4.4d). A cooperative fixing a price at 11pm saves; it submits
   * when the file is complete, and submitting is irreversible from its side —
   * `PENDING_REVIEW` is the platform's queue.
   *
   * Which one a click meant is held in a ref rather than in state: setting
   * state inside the click would re-render before `handleSubmit` reads it.
   */
  const intentRef = useRef<'save' | 'submit'>('save');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    values:
      product === undefined
        ? BLANK
        : {
            name: product.name,
            slug: product.slug,
            categoryId: product.categoryId,
            originProvinceId: product.originProvinceId,
            summary: product.summary ?? '',
            description: product.description ?? '',
            sku: defaultVariant?.sku ?? '',
            variantName: defaultVariant?.name ?? '',
            priceMinor: String(defaultVariant?.priceMinor ?? 0),
            stockQuantity: String(defaultVariant?.stockQuantity ?? 0),
            packagingSpec: defaultVariant?.packagingSpec ?? '',
            netWeightGrams: defaultVariant?.netWeightGrams?.toString() ?? '',
            grossWeightGrams: defaultVariant?.grossWeightGrams?.toString() ?? '',
            lengthCm: defaultVariant?.lengthCm?.toString() ?? '',
            widthCm: defaultVariant?.widthCm?.toString() ?? '',
            heightCm: defaultVariant?.heightCm?.toString() ?? '',
            shelfLifeDays: defaultVariant?.shelfLifeDays?.toString() ?? '',
          },
  });

  const isSaving =
    createProduct.isPending ||
    updateProduct.isPending ||
    createVariant.isPending ||
    updateVariant.isPending;

  const saveError =
    createProduct.error ?? updateProduct.error ?? createVariant.error ?? updateVariant.error;

  /** The seven packaging columns, as the DTO wants them. */
  function packagingOf(values: FormValues) {
    return {
      ...(optionalText(values.packagingSpec) === undefined
        ? {}
        : { packagingSpec: values.packagingSpec.trim() }),
      ...(optionalInt(values.netWeightGrams) === undefined
        ? {}
        : { netWeightGrams: requiredInt(values.netWeightGrams) }),
      ...(optionalInt(values.grossWeightGrams) === undefined
        ? {}
        : { grossWeightGrams: requiredInt(values.grossWeightGrams) }),
      ...(optionalInt(values.lengthCm) === undefined
        ? {}
        : { lengthCm: requiredInt(values.lengthCm) }),
      ...(optionalInt(values.widthCm) === undefined
        ? {}
        : { widthCm: requiredInt(values.widthCm) }),
      ...(optionalInt(values.heightCm) === undefined
        ? {}
        : { heightCm: requiredInt(values.heightCm) }),
      ...(optionalInt(values.shelfLifeDays) === undefined
        ? {}
        : { shelfLifeDays: requiredInt(values.shelfLifeDays) }),
    };
  }

  async function onSubmit(values: FormValues): Promise<void> {
    if (isEditing) {
      await updateProduct.mutateAsync({
        // Published: only the blurb is editable. The locked four are not merely
        // disabled in the markup, they never reach the request (DR-0012 Q9).
        ...(isPublished
          ? {}
          : {
              name: values.name.trim(),
              slug: values.slug.trim(),
              categoryId: values.categoryId,
              originProvinceId: values.originProvinceId,
            }),
        summary: optionalText(values.summary) ?? null,
        description: optionalText(values.description) ?? null,
      });

      if (defaultVariant !== null) {
        const variantPatch: UpdateVariantBody = {
          priceMinor: requiredInt(values.priceMinor),
          stockQuantity: requiredInt(values.stockQuantity),
          ...(isPublished
            ? {}
            : {
                sku: values.sku.trim(),
                name: values.variantName.trim(),
                ...packagingOf(values),
              }),
        };
        await updateVariant.mutateAsync(variantPatch);
      }

      if (intentRef.current === 'submit') {
        await submitForReview.mutateAsync();
        onSaved(t('toast.submitted'));
        return;
      }

      onSaved(t('toast.updated'));
      return;
    }

    const created = await createProduct.mutateAsync({
      name: values.name.trim(),
      slug: values.slug.trim(),
      categoryId: values.categoryId,
      originProvinceId: values.originProvinceId,
      ...(optionalText(values.summary) === undefined ? {} : { summary: values.summary.trim() }),
      ...(optionalText(values.description) === undefined
        ? {}
        : { description: values.description.trim() }),
    });

    const variant: CreateVariantBody = {
      sku: values.sku.trim(),
      name: values.variantName.trim(),
      priceMinor: requiredInt(values.priceMinor),
      stockQuantity: requiredInt(values.stockQuantity),
      isDefault: true,
      isActive: true,
      ...packagingOf(values),
    };
    await createVariant.mutateAsync({ productId: created.id, body: variant });

    onSaved(t('toast.created'));
  }

  /*
   * `disabled` is written *after* every `{...register(...)}` spread, so that a
   * future `register(..., { disabled })` cannot land on top of the lock. The
   * lock is not cosmetic: the same fields are left out of the payload below,
   * because a disabled control whose value still ships produces exactly the
   * 409 the disabling was meant to prevent.
   */
  const lockedReason = isPublished ? t('form.lockedWhilePublished') : undefined;

  /*
   * An edit form rendered before its product arrives is a form full of blanks,
   * and a fast hand can submit those blanks over a real product. The panel
   * opens either way — the shop sees the title and the close button straight
   * away — but the fields wait for their values.
   */
  if (isEditing && detail.isPending) {
    return (
      <SidePanel
        title={t('form.editTitle')}
        closeLabel={t('actions.close')}
        onClose={onClose}
        width="lg"
      >
        <p className="text-muted-foreground text-body">{t('panel.loading')}</p>
      </SidePanel>
    );
  }

  return (
    <SidePanel
      title={isEditing ? t('form.editTitle') : t('form.createTitle')}
      description={isEditing ? t('form.editDescription') : t('form.createDescription')}
      closeLabel={t('actions.close')}
      onClose={onClose}
      width="lg"
      closeOnOverlayClick={false}
      isFlush
    >
      {/* `isFlush` plus a column layout, so the action bar is a child of the
          form rather than a sibling reaching it through `form="..."`: the two
          behave the same in a browser, and only one of them submits in jsdom. */}
      <form
        noValidate
        className="flex h-full flex-col"
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
        }}
      >
        <Stack gap="loose" className="min-h-0 flex-1 overflow-y-auto p-4">
          {saveError === null ? null : <Alert tone="danger">{t('error.saveFailed')}</Alert>}

          <Stack gap="normal">
            <SectionHeading title={t('form.sectionBasic')} hint={t('form.sectionBasicHint')} />

            <Input
              label={t('form.name')}
              placeholder={t('form.namePlaceholder')}
              error={errors.name?.message}
              {...register('name', {
                required: t('form.errors.nameRequired'),
                maxLength: 255,
              })}
              disabled={isPublished}
              {...(lockedReason === undefined ? {} : { title: lockedReason })}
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
              options={categories.options}
              error={errors.categoryId?.message}
              {...register('categoryId', { required: t('form.errors.categoryRequired') })}
              disabled={isPublished}
              {...(lockedReason === undefined ? {} : { title: lockedReason })}
            />

            <Select
              label={t('form.province')}
              placeholder={t('form.provincePlaceholder')}
              options={provinces.options}
              error={errors.originProvinceId?.message}
              {...register('originProvinceId', { required: t('form.errors.provinceRequired') })}
              disabled={isPublished}
              {...(lockedReason === undefined ? {} : { title: lockedReason })}
            />

            <Textarea
              label={t('form.summary')}
              placeholder={t('form.summaryPlaceholder')}
              rows={2}
              {...register('summary', { maxLength: 500 })}
            />

            <Textarea label={t('form.description')} rows={4} {...register('description')} />
          </Stack>

          <Stack gap="normal">
            <SectionHeading
              title={t('form.sectionCertification')}
              hint={t('form.sectionCertificationHint')}
            />
            <p className="text-muted-foreground text-body">{t('certification.readOnly')}</p>
          </Stack>

          <Stack gap="normal">
            <SectionHeading
              title={t('form.sectionPackaging')}
              hint={t('form.sectionPackagingHint')}
            />

            <Input
              label={t('form.sku')}
              placeholder={t('form.skuPlaceholder')}
              error={errors.sku?.message}
              {...register('sku', { required: t('form.errors.skuRequired'), maxLength: 100 })}
              disabled={isPublished}
              {...(lockedReason === undefined ? {} : { title: lockedReason })}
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
              {...(lockedReason === undefined ? {} : { title: lockedReason })}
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

            <Input
              label={t('form.packagingSpec')}
              placeholder={t('form.packagingSpecPlaceholder')}
              {...register('packagingSpec', { maxLength: 255 })}
              disabled={isPublished}
              {...(lockedReason === undefined ? {} : { title: lockedReason })}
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
        </Stack>

        <StickyFormBar>
          <Button variant="outline" onClick={onClose}>
            {t('actions.cancel')}
          </Button>
          <Button
            type="submit"
            variant={isDraft ? 'outline' : 'primary'}
            isLoading={isSaving}
            onClick={() => {
              intentRef.current = 'save';
            }}
          >
            {/* A published product is not a draft, so saving it is "Lưu thay
                đổi"; a draft says what it is. */}
            {isEditing ? (isDraft ? t('form.saveDraft') : t('form.submitEdit')) : t('form.submit')}
          </Button>
          {/* Only a draft can be submitted, and only an existing one: a product
              being created has no id to send yet, and the platform queue is
              not where a half-filled form belongs. */}
          {isEditing && isDraft ? (
            <Button
              type="submit"
              isLoading={isSaving || submitForReview.isPending}
              onClick={() => {
                intentRef.current = 'submit';
              }}
            >
              {t('form.submitForReview')}
            </Button>
          ) : null}
        </StickyFormBar>
      </form>
    </SidePanel>
  );
}
