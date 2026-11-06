import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState, type BaseSyntheticEvent } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import {
  useCreateHomeSection,
  useSetHomeSectionProducts,
  useUpdateHomeSection,
} from '@/features/admin-storefront/api/use-home-sections';
import {
  createSectionFormSchema,
  type SectionFormValues,
} from '@/features/admin-storefront/schemas/section-form.schema';
import type {
  AdminHomeSection,
  PickedProduct,
  UpdateHomeSectionBody,
} from '@/features/admin-storefront/types';
import { ApiError } from '@/lib/http/client';

const FORM_FIELDS = [
  'title',
  'displayType',
  'maxItems',
  'selectionMode',
] as const satisfies readonly (keyof SectionFormValues)[];

/** The figure Figma prints as the placeholder ("VD: 15"), used as the default. */
const DEFAULT_MAX_ITEMS = '15';

function formFrom(section: AdminHomeSection | undefined): SectionFormValues {
  if (section === undefined) {
    return {
      title: '',
      displayType: 'CAROUSEL',
      maxItems: DEFAULT_MAX_ITEMS,
      selectionMode: 'MANUAL',
    };
  }
  return {
    title: section.title,
    displayType: section.displayType,
    maxItems: String(section.maxItems),
    selectionMode: section.selectionMode,
  };
}

function pickedFrom(section: AdminHomeSection | undefined): PickedProduct[] {
  return (section?.products ?? []).map((product) => ({
    id: product.id,
    name: product.name,
    vendorName: null,
    isPublic: product.isPublic,
  }));
}

function sameIds(left: readonly { id: string }[], right: readonly { id: string }[]): boolean {
  return left.length === right.length && left.every((item, index) => item.id === right[index]?.id);
}

export interface UseSectionFormResult {
  form: UseFormReturn<SectionFormValues>;
  picked: PickedProduct[];
  setPicked: (next: PickedProduct[]) => void;
  submitError: string | null;
  isSubmitting: boolean;
  onSubmit: (event?: BaseSyntheticEvent) => Promise<void>;
}

/**
 * "Thêm Phân khu mới" (`449:24958`) and "Sửa". The four Figma fields go
 * through `react-hook-form`; the carousel's hand-picked products are a list,
 * not an input, and are kept beside it.
 *
 * Saving is up to two requests: the section itself, then its product list
 * when it is a carousel and the list changed. If the second one fails after a
 * create, the created section becomes the baseline, so pressing "Lưu" again
 * only retries the list instead of creating a twin.
 */
export function useSectionForm(
  section: AdminHomeSection | undefined,
  onSaved: (message: string) => void,
  onUnchanged: () => void,
): UseSectionFormResult {
  const { t } = useTranslation('adminStorefront');
  const schema = useMemo(() => createSectionFormSchema(t), [t]);
  const form = useForm<SectionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: formFrom(section),
  });
  const [picked, setPicked] = useState<PickedProduct[]>(() => pickedFrom(section));
  const [created, setCreated] = useState<AdminHomeSection | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const createSection = useCreateHomeSection();
  const updateSection = useUpdateHomeSection();
  const setProducts = useSetHomeSectionProducts();
  const isSubmitting = createSection.isPending || updateSection.isPending || setProducts.isPending;

  function showError(error: unknown): void {
    if (!(error instanceof ApiError)) {
      setSubmitError(t('sections.form.errors.saveFailed'));
      return;
    }
    const placed = (error.invalidParams ?? []).flatMap((param) => {
      const field = FORM_FIELDS.find((candidate) => candidate === param.name);
      return field === undefined ? [] : [{ field, message: param.reason }];
    });
    placed.forEach(({ field, message }) => {
      form.setError(field, { message });
    });
    setSubmitError(placed.length > 0 ? null : error.message);
  }

  async function save(values: SectionFormValues): Promise<void> {
    setSubmitError(null);
    const title = values.title.trim();
    const maxItems = Number(values.maxItems);
    const baseline = section ?? created;

    try {
      let target: AdminHomeSection;
      let changed = false;
      if (baseline === undefined) {
        target = await createSection.mutateAsync({
          title,
          displayType: values.displayType,
          maxItems,
          selectionMode: values.selectionMode,
        });
        setCreated(target);
        changed = true;
      } else {
        const body: UpdateHomeSectionBody = {};
        if (title !== baseline.title) body.title = title;
        if (values.displayType !== baseline.displayType) body.displayType = values.displayType;
        if (maxItems !== baseline.maxItems) body.maxItems = maxItems;
        target = baseline;
        if (Object.keys(body).length > 0) {
          target = await updateSection.mutateAsync({ id: baseline.id, body });
          changed = true;
        }
      }

      if (values.displayType === 'CAROUSEL' && !sameIds(picked, target.products)) {
        await setProducts.mutateAsync({
          id: target.id,
          productIds: picked.map((product) => product.id),
        });
        changed = true;
      }

      if (!changed) {
        onUnchanged();
        return;
      }
      onSaved(
        section === undefined
          ? t('sections.toast.created', { name: title })
          : t('sections.toast.updated', { name: title }),
      );
    } catch (error) {
      showError(error);
    }
  }

  return {
    form,
    picked,
    setPicked,
    submitError,
    isSubmitting,
    onSubmit: form.handleSubmit(save),
  };
}
