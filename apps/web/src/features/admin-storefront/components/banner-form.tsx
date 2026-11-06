import { useTranslation } from 'react-i18next';

import {
  BANNER_IMAGE_MAX_BYTES,
  BANNER_IMAGE_MIME_TYPES,
} from '@/features/admin-storefront/api/upload-banner-image';
import { useBannerForm } from '@/features/admin-storefront/hooks/use-banner-form';
import { NO_TARGET } from '@/features/admin-storefront/schemas/banner-form.schema';
import type { AdminBannerDetail } from '@/features/admin-storefront/types';
import {
  Alert,
  Button,
  DateTimeField,
  ImageField,
  Input,
  NumberField,
  Textarea,
} from '@/shared/ui';

import { BannerCtaFields } from './banner-cta-fields';
import { BannerPreview } from './banner-preview';

export interface BannerFormProps {
  detail: AdminBannerDetail | undefined;
  onCancel: () => void;
  onSaved: (message: string) => void;
}

/**
 * The four Figma fields — "Tên banner", "Hình ảnh", "Vị trí hiển thị",
 * "Đường dẫn (Link)" — plus what the table needs and Figma did not draw
 * (DR-0042 deviations #27–#29): a description, an optional phone picture, and
 * the display window, whose start is NOT NULL.
 *
 * There is no placement field: `ck_banners_placement` accepts only
 * `HOME_HERO`, and "Vị trí hiển thị" is the order on the carousel.
 */
export function BannerForm({ detail, onCancel, onSaved }: BannerFormProps) {
  const { t } = useTranslation('adminStorefront');
  const {
    form,
    desktopFile,
    setDesktopFile,
    mobileFile,
    setMobileFile,
    imageError,
    submitError,
    isSubmitting,
    onSubmit,
  } = useBannerForm(detail, onSaved);
  const {
    register,
    watch,
    formState: { errors },
  } = form;

  return (
    /* The buttons are children of the form rather than the dialog footer
       reaching it through `form="..."`: both submit in a browser, only one of
       them submits in jsdom. */
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        void onSubmit(event);
      }}
    >
      <BannerPreview
        title={watch('title')}
        description={watch('description')}
        ctaLabel={watch('targetType') === NO_TARGET ? null : watch('ctaLabel')}
        desktopFile={desktopFile}
        mobileFile={mobileFile}
        currentDesktopUrl={detail?.desktopImage.url ?? null}
        currentMobileUrl={detail?.mobileImage?.url ?? null}
      />

      <Input
        label={t('banners.form.title')}
        placeholder={t('banners.form.titlePlaceholder')}
        isRequired
        disabled={isSubmitting}
        error={errors.title?.message}
        {...register('title')}
      />

      <Textarea
        label={t('banners.form.description')}
        placeholder={t('banners.form.descriptionPlaceholder')}
        rows={2}
        disabled={isSubmitting}
        error={errors.description?.message}
        {...register('description')}
      />

      <ImageField
        label={t('banners.form.image')}
        file={desktopFile}
        onChange={setDesktopFile}
        currentUrl={detail?.desktopImage.url ?? null}
        accept={BANNER_IMAGE_MIME_TYPES}
        maxBytes={BANNER_IMAGE_MAX_BYTES}
        error={imageError}
        isDisabled={isSubmitting}
      />

      <ImageField
        label={t('banners.form.mobileImage')}
        file={mobileFile}
        onChange={setMobileFile}
        currentUrl={detail?.mobileImage?.url ?? null}
        accept={BANNER_IMAGE_MIME_TYPES}
        maxBytes={BANNER_IMAGE_MAX_BYTES}
        isDisabled={isSubmitting}
      />

      <NumberField
        label={t('banners.form.sortOrder')}
        placeholder={t('banners.form.sortOrderPlaceholder')}
        hint={t('banners.form.sortOrderHint')}
        min={0}
        step={1}
        isRequired
        disabled={isSubmitting}
        error={errors.sortOrder?.message}
        {...register('sortOrder')}
      />

      <BannerCtaFields
        register={register}
        errors={errors}
        targetType={watch('targetType')}
        isDisabled={isSubmitting}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <DateTimeField
          label={t('banners.form.startsAt')}
          disabled={isSubmitting}
          error={errors.startsAt?.message}
          {...register('startsAt')}
        />
        <DateTimeField
          label={t('banners.form.endsAt')}
          hint={t('banners.form.endsAtHint')}
          disabled={isSubmitting}
          error={errors.endsAt?.message}
          {...register('endsAt')}
        />
      </div>

      {submitError === null ? null : <Alert tone="danger">{submitError}</Alert>}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" isLoading={isSubmitting}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}
