import { useRef, type BaseSyntheticEvent } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  useCreateProduct,
  useCreateVariant,
  useSubmitForReview,
  useUpdateProduct,
  useUpdateVariant,
} from '@/features/vendor-catalog/api/use-product-mutations';
import { useVendorProductDetail } from '@/features/vendor-catalog/api/use-vendor-products';
import type { MediaQueue } from '@/features/vendor-catalog/hooks/use-media-queue';
import { certificationDraftIssue, type MediaFailure } from '@/features/vendor-catalog/media-queue';
import { toProductStatus } from '@/features/vendor-catalog/types';
import type {
  CreateVariantBody,
  UpdateVariantBody,
  VendorProductDetail,
} from '@/features/vendor-catalog/types';

/** Same expression as `CreateProductSchema` and `ck_products_slug`. */
export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface ProductFormValues {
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

const BLANK: ProductFormValues = {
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
export function optionalInt(value: string): number | undefined {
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

export interface ProductFormController {
  form: UseFormReturn<ProductFormValues>;
  /** The product being edited, once it arrives; `undefined` while creating. */
  product: VendorProductDetail | undefined;
  /** `undefined` while creating; the product being edited once it arrives. */
  isEditing: boolean;
  /** An edit form whose product has not arrived yet must not accept a submit. */
  isLoadingDetail: boolean;
  isPublished: boolean;
  isDraft: boolean;
  isSaving: boolean;
  isSubmittingForReview: boolean;
  hasSaveError: boolean;
  /**
   * The platform refused to take the product for review because it still sits
   * in the temporary category (Q68); the page says so in plain words.
   */
  hasCategoryRequiredError: boolean;
  /** Which button was pressed; read by `submit` after the browser validates. */
  setIntent: (intent: 'save' | 'submit') => void;
  submit: (event: BaseSyntheticEvent) => void;
}

export interface UseProductFormOptions {
  /** `undefined` creates; a uuid edits that product. */
  productId: string | undefined;
  /** `admin` reads through the platform's endpoint; the form is read-only there. */
  scope?: 'vendor' | 'admin';
  onSaved: (message: string) => void;
  /**
   * The photos and the certificate held back on the create page (DR-0055 §2).
   * Absent where there is nothing to hold, i.e. every page but the create one.
   */
  queue?: MediaQueue | undefined;
  /**
   * The product was created but some of its files did not go up. The page
   * opens the edit form of that product and lists them (DR-0055 §2).
   */
  onCreatedWithIssues?: ((productId: string, failures: MediaFailure[]) => void) | undefined;
  /**
   * The ids the category select offers. A product in the temporary category is
   * hidden from the shop by RLS, so its `categoryId` is not among them and the
   * select must show empty rather than the first option (DR-0055 §1).
   */
  categoryIds?: readonly string[] | undefined;
}

/**
 * The rules of the product form, held once for the two shells that render it:
 * the side panel of `/vendor/products` and the full page of
 * `/vendor/products/new` (DR-0030).
 *
 * The locking rule is the reason this hook knows about `PUBLISHED` at all.
 * `VendorProductsService` refuses `name`, `slug`, `categoryId` and
 * `originProvinceId` on a published product, and refuses the SKU, the variant
 * name and all seven packaging columns with it. Both halves of that rule live
 * here: the shells disable the controls, and the payload below leaves the same
 * fields out — a disabled control whose value still ships produces exactly the
 * 409 the disabling was meant to prevent.
 */
export function useProductForm({
  productId,
  scope = 'vendor',
  onSaved,
  queue,
  onCreatedWithIssues,
  categoryIds = [],
}: UseProductFormOptions): ProductFormController {
  const { t } = useTranslation('vendorCatalog');
  const isEditing = productId !== undefined;

  const detail = useVendorProductDetail(productId, scope);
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

  const form = useForm<ProductFormValues>({
    values:
      product === undefined
        ? BLANK
        : {
            name: product.name,
            slug: product.slug,
            // Judged only once the list has arrived: before that every product
            // would look uncategorised and the field would flicker blank.
            categoryId:
              categoryIds.length === 0 || categoryIds.includes(product.categoryId)
                ? product.categoryId
                : '',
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
    (queue?.isSending ?? false) ||
    createProduct.isPending ||
    updateProduct.isPending ||
    createVariant.isPending ||
    updateVariant.isPending;

  const saveError =
    createProduct.error ??
    updateProduct.error ??
    createVariant.error ??
    updateVariant.error ??
    submitForReview.error;

  /** The seven packaging columns, as the DTO wants them. */
  function packagingOf(values: ProductFormValues) {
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

  async function onSubmit(values: ProductFormValues): Promise<void> {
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
      } else {
        /*
         * A product seeded from an accepted application has no variant: the
         * application never collects SKU or price. Skipping the write here
         * dropped everything typed in the pricing and packaging sections, so
         * the next visit showed the same blank form. The first save creates
         * the default variant instead.
         */
        const variant: CreateVariantBody = {
          sku: values.sku.trim(),
          name: values.variantName.trim(),
          priceMinor: requiredInt(values.priceMinor),
          stockQuantity: requiredInt(values.stockQuantity),
          isDefault: true,
          isActive: true,
          ...packagingOf(values),
        };
        await createVariant.mutateAsync({ productId, body: variant });
      }

      if (intentRef.current === 'submit') {
        await submitForReview.mutateAsync();
        onSaved(t('toast.submitted'));
        return;
      }

      onSaved(t('toast.updated'));
      return;
    }

    // A half-filled certificate is stopped before anything is created: sending
    // it later would 422 with a product already saved.
    if (queue !== undefined && certificationDraftIssue(queue.certification, true) !== null) {
      queue.setCertificationGap(true);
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

    const failures = queue === undefined ? [] : await queue.send(created.id);
    if (failures.length > 0 && onCreatedWithIssues !== undefined) {
      onCreatedWithIssues(created.id, failures);
      return;
    }

    onSaved(t('toast.created'));
  }

  return {
    form,
    product,
    isEditing,
    isLoadingDetail: isEditing && detail.isPending,
    isPublished,
    isDraft,
    isSaving,
    isSubmittingForReview: submitForReview.isPending,
    hasSaveError: saveError !== null,
    hasCategoryRequiredError: submitForReview.error?.status === 422,
    setIntent: (intent) => {
      intentRef.current = intent;
    },
    submit: (event) => {
      // `handleSubmit` re-throws what `onSubmit` throws. Every such failure is
      // already on screen through a mutation's error state, so the rejection
      // has nowhere further to go.
      form
        .handleSubmit(onSubmit)(event)
        .catch(() => undefined);
    },
  };
}
