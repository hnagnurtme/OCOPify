import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState, type BaseSyntheticEvent } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { uploadBannerImage } from '@/features/admin-storefront/api/upload-banner-image';
import {
  useCreateBanner,
  useUpdateBanner,
} from '@/features/admin-storefront/api/use-banner-mutations';
import {
  bannerFormFrom,
  blankBannerForm,
  scalarFieldsFrom,
} from '@/features/admin-storefront/form-mapping';
import {
  createBannerFormSchema,
  type BannerFormValues,
} from '@/features/admin-storefront/schemas/banner-form.schema';
import type {
  AdminBannerDetail,
  CreateBannerBody,
  UpdateBannerBody,
} from '@/features/admin-storefront/types';
import { ApiError } from '@/lib/http/client';

const FORM_FIELDS = [
  'title',
  'description',
  'sortOrder',
  'ctaLabel',
  'startsAt',
  'endsAt',
] as const satisfies readonly (keyof BannerFormValues)[];

function formFieldFor(name: string): (typeof FORM_FIELDS)[number] | undefined {
  // `cta.label` and friends arrive dotted; the form keeps the CTA label flat.
  const key = name === 'cta.label' ? 'ctaLabel' : name;
  return FORM_FIELDS.find((candidate) => candidate === key);
}

export interface UseBannerFormResult {
  form: UseFormReturn<BannerFormValues>;
  desktopFile: File | null;
  setDesktopFile: (file: File | null) => void;
  mobileFile: File | null;
  setMobileFile: (file: File | null) => void;
  imageError: string | undefined;
  submitError: string | null;
  isSubmitting: boolean;
  onSubmit: (event?: BaseSyntheticEvent) => Promise<void>;
}

/**
 * Create and edit share one form. Pictures upload on submit, not on pick:
 * an admin who picks three images and cancels should not leave three orphaned
 * assets in the bucket.
 *
 * Only the fields the API rejected by name are put on the inputs (rule 04
 * §E3); anything else — a target that is not public, a banner no longer in
 * `DRAFT` — is printed above the buttons word for word, because that sentence
 * names the one thing to fix (DR-0018 decision 9).
 */
export function useBannerForm(
  detail: AdminBannerDetail | undefined,
  onSaved: (message: string) => void,
): UseBannerFormResult {
  const { t } = useTranslation('adminStorefront');
  const schema = useMemo(() => createBannerFormSchema(t), [t]);
  const form = useForm<BannerFormValues>({
    resolver: zodResolver(schema),
    defaultValues: detail === undefined ? blankBannerForm() : bannerFormFrom(detail),
  });

  const [desktopFile, setDesktopFile] = useState<File | null>(null);
  const [mobileFile, setMobileFile] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | undefined>(undefined);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const createBanner = useCreateBanner();
  const updateBanner = useUpdateBanner();

  async function upload(): Promise<{ desktop?: string; mobile?: string } | null> {
    setIsUploading(true);
    try {
      const desktop = desktopFile === null ? undefined : await uploadBannerImage(desktopFile);
      const mobile = mobileFile === null ? undefined : await uploadBannerImage(mobileFile);
      return {
        ...(desktop === undefined ? {} : { desktop }),
        ...(mobile === undefined ? {} : { mobile }),
      };
    } catch {
      setSubmitError(t('banners.form.errors.uploadFailed'));
      return null;
    } finally {
      setIsUploading(false);
    }
  }

  async function save(values: BannerFormValues): Promise<void> {
    setSubmitError(null);
    if (detail === undefined && desktopFile === null) {
      setImageError(t('banners.form.errors.imageRequired'));
      return;
    }
    setImageError(undefined);

    const assets = await upload();
    if (assets === null) return;
    const fields = scalarFieldsFrom(values);

    try {
      if (detail === undefined) {
        const body: CreateBannerBody = {
          ...fields,
          placement: 'HOME_HERO',
          desktopAssetId: assets.desktop ?? '',
          mobileAssetId: assets.mobile ?? null,
        };
        await createBanner.mutateAsync(body);
        onSaved(t('banners.toast.created'));
        return;
      }
      const body: UpdateBannerBody = {
        ...fields,
        ...(assets.desktop === undefined ? {} : { desktopAssetId: assets.desktop }),
        ...(assets.mobile === undefined ? {} : { mobileAssetId: assets.mobile }),
      };
      await updateBanner.mutateAsync({ id: detail.id, body });
      onSaved(t('banners.toast.updated'));
    } catch (error) {
      if (!(error instanceof ApiError)) {
        setSubmitError(t('banners.form.errors.saveFailed'));
        return;
      }
      let placed = false;
      for (const param of error.invalidParams ?? []) {
        const field = formFieldFor(param.name);
        if (field === undefined) continue;
        form.setError(field, { message: param.reason });
        placed = true;
      }
      if (!placed) setSubmitError(error.message);
    }
  }

  return {
    form,
    desktopFile,
    setDesktopFile,
    mobileFile,
    setMobileFile,
    imageError,
    submitError,
    isSubmitting: isUploading || createBanner.isPending || updateBanner.isPending,
    onSubmit: form.handleSubmit(save),
  };
}
